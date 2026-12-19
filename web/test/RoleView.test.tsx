import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RoleView } from "../src/RoleView.js";

describe("RoleView", () => {
  it("renders the collection view for the collection role", () => {
    render(<RoleView role="collection" />);
    expect(
      screen.getByRole("heading", { name: /collection point/i }),
    ).toBeInTheDocument();
  });

  it("renders the runner view for the runner role", () => {
    render(<RoleView role="runner" />);
    expect(screen.getByRole("heading", { name: /runner/i })).toBeInTheDocument();
  });

  it("renders the role picker when the role is unresolved", () => {
    render(<RoleView role={null} />);
    expect(
      screen.getByRole("heading", { name: /choose your role/i }),
    ).toBeInTheDocument();
  });
});
