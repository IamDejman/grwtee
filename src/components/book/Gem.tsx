/** A birthstone button, drawn around 0,0 with a radius of 10. */
export function Gem({ colour }: { colour: string }) {
  return (
    <g>
      <circle r="11" fill="#C9A24A" />
      <circle r="11" fill="none" stroke="#6E5015" strokeWidth=".7" />
      <path d="M-3.7-9h7.4L9-3.7v7.4L3.7 9h-7.4L-9 3.7v-7.4Z" fill={colour} />
      <path d="M-3.7-9h7.4L2.2-5.2h-4.4ZM-9-3.7-3.7-9l1.5 3.8-3 3Z" fill="#FFFFFF" opacity=".55" />
      <path d="M9 3.7 3.7 9 2.2 5.2l3-3ZM3.7 9h-7.4l1.5-3.8h4.4Z" fill="#000000" opacity=".28" />
      <path d="M-2.2-5.2h4.4l3 3v4.4l-3 3h-4.4l-3-3v-4.4Z" fill="#FFFFFF" opacity=".14" stroke="#FFFFFF" strokeOpacity=".5" strokeWidth=".4" />
    </g>
  );
}
