import type { ReactNode } from "react";
import { render } from "@testing-library/react";
import { AnalyticsProvider } from "../AnalyticsProvider";

let path = "/";
jest.mock("next/navigation", () => ({ usePathname: () => path }));
jest.mock("next/script", () => ({
  __esModule: true,
  default: ({ id, children }: { id: string; children?: ReactNode }) => <script type="text/plain" data-testid={id}>{children}</script>
}));

const goTo = (to: string) => window.history.pushState(null, "", to);
const off = () => (window as unknown as Record<string, unknown>)["ga-disable-G-TEST"];

it("switches Google off on private pages, even once its script is loaded", () => {
  const { getByTestId } = render(<AnalyticsProvider gaId="G-TEST" />);
  window.eval(getByTestId("ga-init").textContent ?? "");
  const privatePages = [
    "/agreement/token",
    "/looks/token",
    "/admin",
    "/admin/dashboard",
    "/admin/clients/records/c1",
    "/book/manage/token",
    "/december/manage",
    "/december/manage/token",
    "/delete-account/confirm"
  ];
  for (const to of privatePages) {
    goTo(to);
    expect([to, off()]).toEqual([to, true]);
  }
  for (const to of ["/", "/book", "/december", "/delete-account", "/agreements-explained", "/administrator-tips"]) {
    goTo(to);
    expect([to, off()]).toEqual([to, false]);
  }
});

it("loads nothing from Google on a private page", () => {
  path = "/agreement/token";
  expect(render(<AnalyticsProvider gaId="G-TEST" />).container).toBeEmptyDOMElement();
});
