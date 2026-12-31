import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { PdfButtons, useWork } from "../pdf-file";

const pdf = new File(["x"], "Lookbook.pdf", { type: "application/pdf" });
const refusal = (name: string) => new DOMException("no", name);
const share = jest.fn();
const saved = jest.fn();

function Window({ make }: { make: () => Promise<File> }) {
  const work = useWork();
  const [file, setFile] = useState<File | null>(null);
  return (
    <>
      <PdfButtons
        made={file !== null}
        work={work}
        make={async () => {
          const it = file ?? (await make());
          setFile(it);
          return it;
        }}
      />
      {work.error ? <p role="alert">{work.error}</p> : null}
    </>
  );
}

const device = ({ touch, vendor }: { touch: boolean; vendor: string }) => {
  window.matchMedia = jest.fn().mockReturnValue({ matches: touch });
  Object.defineProperty(navigator, "vendor", { configurable: true, value: vendor });
  Object.assign(navigator, { canShare: () => true, share });
};
const iPhone = { touch: true, vendor: "Apple Computer, Inc." };
const names = () => screen.getAllByRole("button").map((b) => b.textContent);
const tap = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));

beforeEach(() => {
  share.mockReset().mockResolvedValue(undefined);
  saved.mockReset();
  URL.createObjectURL = jest.fn(() => "blob:x");
  URL.revokeObjectURL = jest.fn();
  jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    saved(this.download);
  });
});

it("has one button on an iPhone, which shares the file with no link", async () => {
  device(iPhone);
  render(<Window make={async () => pdf} />);
  expect(names()).toEqual(["Send or save PDF"]);
  await tap("Send or save PDF");
  expect(share).toHaveBeenCalledWith({ files: [pdf] });
  expect(saved).not.toHaveBeenCalled();
});

it("keeps both on other phones, and only the download on a computer", () => {
  device({ touch: true, vendor: "Google Inc." });
  const { unmount } = render(<Window make={async () => pdf} />);
  expect(names()).toEqual(["Send PDF", "Download PDF"]);
  unmount();
  device({ touch: false, vendor: "Apple Computer, Inc." });
  render(<Window make={async () => pdf} />);
  expect(names()).toEqual(["Download PDF"]);
});

it("says it's working, then asks for another tap when the first one ran out", async () => {
  device(iPhone);
  let finish = (_: File) => {};
  render(<Window make={() => new Promise((resolve) => (finish = resolve))} />);
  await tap("Send or save PDF");
  expect(names()).toEqual(["Making PDF…"]);
  share.mockRejectedValueOnce(refusal("NotAllowedError"));
  await act(async () => finish(pdf));
  await tap("PDF ready, tap again");
  expect(share).toHaveBeenCalledTimes(2);
  expect(names()).toEqual(["Send or save PDF"]);
});

it("downloads the file when a new tap is refused too", async () => {
  device(iPhone);
  share.mockRejectedValue(refusal("NotAllowedError"));
  render(<Window make={async () => pdf} />);
  await tap("Send or save PDF");
  await tap("PDF ready, tap again");
  expect(saved).toHaveBeenCalledWith("Lookbook.pdf");
});

it("works again while a share sheet hasn't reported back", async () => {
  device(iPhone);
  share.mockReturnValue(new Promise(() => {}));
  render(<Window make={async () => pdf} />);
  await tap("Send or save PDF");
  expect(screen.getByRole("button")).toBeEnabled();
});

it("says so when it can't be made or sent, and stays quiet when they close the sheet", async () => {
  device(iPhone);
  const make = jest.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValue(pdf);
  render(<Window make={make} />);
  await tap("Send or save PDF");
  expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
  share.mockRejectedValueOnce(refusal("DataError"));
  await tap("Send or save PDF");
  expect(screen.getByRole("alert")).toBeInTheDocument();
  share.mockRejectedValueOnce(refusal("AbortError"));
  await tap("Send or save PDF");
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
});
