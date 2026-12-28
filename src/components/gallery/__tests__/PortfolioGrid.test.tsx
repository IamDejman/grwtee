import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { slides } from "@/lib/slideshow-data";
import { PortfolioGrid } from "../PortfolioGrid";

const WIDTH = 390;
const VIDEO = slides.findIndex((slide) => slide.type === "video");
let still = false;

// The viewer needs these, and jsdom has none of them.
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
Object.assign(Element.prototype, {
  animate: () => ({ finished: Promise.resolve() }),
  getAnimations: () => [],
  scrollIntoView: () => {},
  scrollTo(this: Element, { left = 0 }: ScrollToOptions) {
    this.scrollLeft = left;
  }
});
Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => WIDTH });

const play = jest.fn();

// The viewer is fetched at the first press. On a busy computer that alone can take longer than a test waits.
beforeAll(() => import("../PortfolioLightbox"), 30_000);

beforeEach(() => {
  still = false;
  window.matchMedia = jest.fn(() => ({ matches: still, addEventListener: jest.fn(), removeEventListener: jest.fn() })) as unknown as typeof window.matchMedia;
  // As in a browser, the events come a moment after the calls.
  play.mockReset().mockImplementation(async function (this: HTMLVideoElement) {
    await null;
    fireEvent.play(this);
  });
  jest.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(play);
  jest.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(async function (this: HTMLVideoElement) {
    await null;
    fireEvent.pause(this);
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  Reflect.deleteProperty(window, "visualViewport");
});

const photo = (i: number) => screen.getByRole("button", { name: slides[i].alt });
const place = (i: number) => `${slides[i].alt}, ${i + 1} of ${slides.length}`;
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

/** Opens the viewer at one photo and gives back the strip the photos stand on. */
async function openAt(i: number) {
  render(<PortfolioGrid slides={slides} />);
  photo(i).focus();
  fireEvent.click(photo(i));
  const viewer = await screen.findByRole("dialog", { name: place(i) });
  return viewer.querySelector<HTMLElement>("[tabindex='-1'].snap-x")!;
}

describe("PortfolioGrid", () => {
  it("shows every piece, whole", () => {
    render(<PortfolioGrid slides={slides} />);
    const photos = screen.getAllByRole("button");
    expect(photos.map((button) => within(button).getByRole("img").getAttribute("alt"))).toEqual(slides.map(({ alt }) => alt));
    photos.forEach((button, i) => {
      expect(within(button).getByRole("img")).toHaveAttribute("width", String(slides[i].width));
      expect(within(button).getByRole("img")).toHaveAttribute("height", String(slides[i].height));
    });
  });

  it("keeps the bag closed when there is nothing to show", () => {
    const { container } = render(<PortfolioGrid slides={[]} />);
    expect(container.querySelector(".bag-closed")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("opens the photo that was pressed and stops at both ends", async () => {
    await openAt(1);
    press("Previous");
    expect(screen.getByRole("dialog", { name: place(0) })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toHaveAttribute("aria-disabled", "true");
    press("Previous");
    expect(screen.getByRole("dialog", { name: place(0) })).toBeInTheDocument();

    slides.slice(1).forEach(() => press("Next"));
    expect(screen.getByRole("dialog", { name: place(slides.length - 1) })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toHaveAttribute("aria-disabled", "true");
    press("Next");
    expect(screen.getByRole("dialog", { name: place(slides.length - 1) })).toBeInTheDocument();
  });

  it("moves with the arrow keys, and Escape gives focus to the last photo seen", async () => {
    await openAt(0);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    // The browser's own shortcut for going back.
    fireEvent.keyDown(window, { key: "ArrowLeft", altKey: true });
    expect(screen.getByRole("dialog", { name: place(2) })).toBeInTheDocument();

    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(photo(2)).toHaveFocus());
  });

  it("gives focus to the last photo seen on a slow phone, which can draw before the dialog lets go of it", async () => {
    await openAt(0);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    jest.spyOn(window, "requestAnimationFrame").mockImplementation((draw) => {
      draw(0);
      return 0;
    });
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await act(async () => {});
    expect(photo(1)).toHaveFocus();
  });

  it("leaves the page at the last photo seen on an iPhone, where the dialog puts it back", async () => {
    jest.spyOn(window.navigator, "platform", "get").mockReturnValue("iPhone");
    const moves: string[] = [];
    jest.spyOn(window, "scrollTo").mockImplementation(() => void moves.push("back"));
    jest.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element) {
      moves.push(within(this as HTMLElement).getByRole("img", { hidden: true }).getAttribute("alt")!);
    });
    await openAt(0);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    Object.defineProperty(window, "scrollY", { configurable: true, value: 900 });
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(photo(1)).toHaveFocus());
    expect(moves.slice(-2)).toEqual(["back", slides[1].alt]);
    Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
  });

  it("follows a swipe once it comes to rest on a photo", async () => {
    const strip = await openAt(0);
    jest.useFakeTimers();
    strip.scrollLeft = WIDTH * 0.6;
    fireEvent.scroll(strip);
    act(() => jest.advanceTimersByTime(200));
    expect(screen.getByRole("dialog", { name: place(0) })).toBeInTheDocument();
    strip.scrollLeft = WIDTH;
    fireEvent.scroll(strip);
    act(() => jest.advanceTimersByTime(200));
    expect(screen.getByRole("dialog", { name: place(1) })).toBeInTheDocument();
  });

  it("goes by the photo on the screen when an arrow is pressed straight after a swipe", async () => {
    const strip = await openAt(0);
    strip.scrollLeft = WIDTH * 3;
    fireEvent.scroll(strip);
    press("Next");
    expect(screen.getByRole("dialog", { name: place(4) })).toBeInTheDocument();
  });

  it("closes onto the photo on the screen straight after a swipe, and lets go of the arrows", async () => {
    const strip = await openAt(0);
    strip.scrollLeft = WIDTH * 3;
    fireEvent.scroll(strip);
    press("Close");
    fireEvent.keyDown(window, { key: "ArrowRight" });
    await waitFor(() => expect(photo(3)).toHaveFocus());
  });

  it("closes from beside the photo, but not with the second tap of a double tap", async () => {
    const strip = await openAt(0);
    fireEvent.click(strip.children[0]);
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
    expect(screen.getByRole("dialog", { name: place(0) })).toBeInTheDocument();
    jest.spyOn(performance, "now").mockReturnValue(performance.now() + 501);
    fireEvent.click(strip.children[0]);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(photo(0)).toHaveFocus());
  });

  it("holds the row still while a photo is zoomed in", async () => {
    const lens = Object.assign(new EventTarget(), { scale: 1 });
    Object.defineProperty(window, "visualViewport", { configurable: true, value: lens });
    const strip = await openAt(0);
    const zoom = (scale: number) => {
      lens.scale = scale;
      lens.dispatchEvent(new Event("resize"));
    };
    expect(strip).not.toHaveAttribute("data-zoomed");
    zoom(2);
    expect(strip).toHaveAttribute("data-zoomed");
    zoom(1);
    expect(strip).not.toHaveAttribute("data-zoomed");
  });

  it("keeps a press that follows close behind the last move", async () => {
    const strip = await openAt(0);
    jest.useFakeTimers();
    press("Next");
    fireEvent.scroll(strip);
    press("Next");
    strip.scrollLeft = WIDTH;
    act(() => jest.advanceTimersByTime(200));
    expect(screen.getByRole("dialog", { name: place(2) })).toBeInTheDocument();
  });

  it("plays a video when it is reached, and keeps focus in the viewer when it is left", async () => {
    const strip = await openAt(VIDEO);
    const pause = await screen.findByRole("button", { name: "Pause video" });
    pause.focus();
    press("Next");
    expect(strip).toHaveFocus();
    expect(await screen.findByRole("button", { name: "Play video" })).toBeInTheDocument();
  });

  it("leaves a video to be played when the browser refuses or less motion is asked for", async () => {
    play.mockRejectedValue(new DOMException("Not allowed", "NotAllowedError"));
    await openAt(VIDEO);
    await act(async () => {});
    expect(play).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Play video" })).toBeInTheDocument();

    still = true;
    press("Next");
    press("Previous");
    expect(play).toHaveBeenCalledTimes(1);
    press("Play video");
    expect(play).toHaveBeenCalledTimes(2);
  });
});
