import { bookingsScreen } from "@/lib/admin/bookings";
import { firstLoad } from "@/lib/admin/first";
import { BookingsScreen } from "./BookingsScreen";

export const metadata = { title: "Bookings" };

export default async function BookingsPage() {
  return <BookingsScreen first={await firstLoad("bookings", bookingsScreen)} />;
}
