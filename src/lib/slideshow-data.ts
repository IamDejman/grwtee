/**
 * Content of the portfolio and its viewer, one look after another. The first photo is the one in the garment bag.
 */

export type SlideCategory = "Styled Look" | "Styling Session";

type Piece = {
  src: string;
  /** The size of the photo or video itself: it is shown whole. */
  width: number;
  height: number;
  alt: string;
  title: string;
  description: string;
  category: SlideCategory;
};

/** `poster` is the frame that stands for a video until it plays. */
export type Slide = (Piece & { type: "image" }) | (Piece & { type: "video"; poster: string });

export const slides: Slide[] = [
  {
    type: "image",
    src: "/slideshow/005353F3-B82C-464A-AFE3-8AB9F61E57DB.jpeg",
    width: 1290,
    height: 1935,
    alt: "A denim mini dress and knee boots under a black coat with brown leather sleeves",
    title: "Curated outfit",
    description: "Everyday elegance tailored to your lifestyle.",
    category: "Styled Look",
  },
  {
    type: "image",
    src: "/slideshow/524B424F-2713-4F70-8B6F-3B24632AD5EB.jpeg",
    width: 1290,
    height: 1935,
    alt: "Yellow aviator glasses with a denim mini dress and a black coat with brown leather sleeves",
    title: "Wardrobe essentials",
    description: "Foundational pieces that mix and match.",
    category: "Styled Look",
  },
  {
    type: "image",
    src: "/slideshow/F43DC580-D67E-4AE2-B6A5-732EBEB1289E.jpeg",
    width: 1290,
    height: 1935,
    alt: "A black coat with leather sleeves, knee boots and a black handbag",
    title: "Refined casual",
    description: "Effortless style for every day.",
    category: "Styled Look",
  },
  {
    type: "image",
    src: "/slideshow/black-velvet-gown.jpeg",
    width: 1290,
    height: 1935,
    alt: "An off-the-shoulder black velvet gown with a layered satin skirt and a black beaded clutch",
    title: "Evening look",
    description: "Made for the big occasion.",
    category: "Styled Look",
  },
  {
    type: "image",
    src: "/slideshow/red-floral-maxi.jpeg",
    width: 1242,
    height: 2208,
    alt: "A one-shoulder red maxi dress with a large blue flower, worn with aviator sunglasses",
    title: "Vacation look",
    description: "Packed and ready for the trip.",
    category: "Styled Look",
  },
  {
    type: "image",
    src: "/slideshow/58EC7F53-EC7B-4852-B11B-7EFAD73428EB.jpeg",
    width: 646,
    height: 968,
    alt: "A navy mini dress with gold buttons over a white shirt, with a blue handbag",
    title: "Statement look",
    description: "Bold choices for special moments.",
    category: "Styled Look",
  },
  {
    type: "image",
    src: "/slideshow/768DE20C-075C-4C39-BC0D-B5DBE5BDF695.jpeg",
    width: 646,
    height: 968,
    alt: "The navy mini dress, white shirt and blue handbag from the front",
    title: "Personal style",
    description: "Reflecting your unique personality.",
    category: "Styled Look",
  },
  {
    type: "image",
    src: "/slideshow/8E80C382-A5CB-40E8-849E-53E60E78E247.jpeg",
    width: 1290,
    height: 1935,
    alt: "A long denim dress with gold buttons and a red clutch",
    title: "Edited silhouette",
    description: "Dressing to flatter and empower.",
    category: "Styled Look",
  },
  {
    type: "video",
    src: "/slideshow/slideshow-video.mp4",
    poster: "/slideshow/slideshow-video.jpg",
    width: 406,
    height: 720,
    alt: "Video of the long denim dress and red clutch in a tiled courtyard",
    title: "Behind the scenes",
    description: "A glimpse into the styling process.",
    category: "Styling Session",
  },
  {
    type: "image",
    src: "/slideshow/IMG_9925.jpeg",
    width: 1047,
    height: 1812,
    alt: "A denim blazer and wide-leg trousers with a black handbag",
    title: "Head-to-toe look",
    description: "Complete outfits curated for you.",
    category: "Styled Look",
  },
  {
    type: "image",
    src: "/slideshow/d2de7734-13a0-4251-ba0c-c21b08124766.jpeg",
    width: 948,
    height: 1281,
    alt: "A long black gown between white columns",
    title: "Seasonal edit",
    description: "Trend-aware pieces that last.",
    category: "Styled Look",
  },
  {
    type: "video",
    src: "/slideshow/styling-in-action.mp4",
    poster: "/slideshow/styling-in-action.jpg",
    width: 720,
    height: 1280,
    alt: "Video of a long patterned kaftan in front of a Christmas tree",
    title: "Styling in action",
    description: "See how we put looks together.",
    category: "Styling Session",
  },
];

export const slideCategories: SlideCategory[] = ["Styled Look", "Styling Session"];
