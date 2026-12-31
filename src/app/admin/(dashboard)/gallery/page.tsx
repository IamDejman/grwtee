import { listGallery } from "@/lib/admin/gallery";
import { firstLoad } from "@/lib/admin/first";
import { GalleryScreen } from "./GalleryScreen";

export const metadata = { title: "Gallery" };

export default async function GalleryPage() {
  return <GalleryScreen first={await firstLoad("gallery", () => listGallery())} />;
}
