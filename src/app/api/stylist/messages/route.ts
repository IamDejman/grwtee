import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireStylistId, stylistError, stylistUnauthorized } from '@/lib/stylist-auth'

/**
 * Messages in one of the stylist's conversations created at or after `after` (an ISO time,
 * normally the newest message the open thread already shows). The thread polls this for new
 * client messages, so the browser never reads Supabase itself. New messages from the client are
 * marked read.
 */
export async function GET(request: NextRequest) {
  const ownerId = await requireStylistId(request)
  if (!ownerId) return stylistUnauthorized()

  const conversationId = request.nextUrl.searchParams.get('conversation_id')
  const after = request.nextUrl.searchParams.get('after')
  if (!conversationId || !after || Number.isNaN(Date.parse(after))) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data: conv } = await admin
    .from('conversations')
    .select('id')
    .eq('id', conversationId)
    .eq('stylist_id', ownerId)
    .maybeSingle()
  if (!conv) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  // At or after: two messages can share a timestamp, and the thread drops ones it already has.
  // All columns: `hidden_at` only exists once the app's script 26 has run.
  const { data: messages, error } = await admin
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .gte('created_at', after)
    .order('created_at', { ascending: true })
    .limit(100)
  if (error) return stylistError(error.message, 500)

  if (messages?.some((m) => m.sender_id !== ownerId)) {
    await admin
      .from('messages')
      .update({ is_read: true })
      .eq('conversation_id', conversationId)
      .neq('sender_id', ownerId)
      .eq('is_read', false)
  }

  return NextResponse.json({ messages: messages ?? [] }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  const ownerId = await requireStylistId(request)
  if (!ownerId) return stylistUnauthorized()

  const body = await request.json()
  const { conversation_id, content } = body

  if (!conversation_id || !content?.trim()) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data: conv } = await admin
    .from('conversations')
    .select('id, client_id')
    .eq('id', conversation_id)
    .eq('stylist_id', ownerId)
    .single()

  if (!conv) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { data: message, error } = await admin
    .from('messages')
    .insert({
      conversation_id,
      sender_id: ownerId,
      content: content.trim()
    })
    .select().single()

  if (error) return stylistError(error.message, 500)

  // Script 27 in the app's repo has the database do this itself and push the message to the
  // client's phone (ARCH-01, ARCH-03). Until it has run, this is what moves the conversation up.
  const { error: moveError } = await admin
    .from('conversations')
    .update({ last_message_at: message.created_at })
    .eq('id', conversation_id)
  if (moveError) console.error('Could not move the conversation up', moveError.message)

  return NextResponse.json({ message }, { status: 201 })
}
