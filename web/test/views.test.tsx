import type { Bundle, Need } from "@warmline/shared";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CollectionView } from "../src/views/collection/CollectionView.js";
import { ShelterView } from "../src/views/shelter/ShelterView.js";

describe("ShelterView", () => {
  it("posting a need shows it in the list as OPEN", async () => {
    const server: Need = {
      shelterId: "t1",
      needId: "n1",
      type: "kids-blanket",
      qty: 10,
      urgency: "high",
      version: 0,
      status: "OPEN",
    };
    render(
      <ShelterView
        shelterId="t1"
        deps={{ post: async () => ({ need: server }), subscribe: () => () => {} }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /post need/i }));
    await waitFor(() =>
      expect(screen.getByText(/10× kids-blanket/i)).toBeInTheDocument(),
    );
    expect(screen.getByText("OPEN")).toBeInTheDocument();
  });
});

describe("CollectionView", () => {
  it("confirming intake adds a bundle to the stock list", async () => {
    const bundle: Bundle = {
      pointId: "p1",
      bundleId: "b1",
      type: "adult-jacket",
      count: 1,
      condition: "good",
      version: 0,
      claimStatus: "AVAILABLE",
    };
    render(
      <CollectionView pointId="p1" deps={{ confirm: async () => ({ bundle }) }} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /confirm intake/i }));
    await waitFor(() =>
      expect(screen.getByText(/1× adult-jacket/i)).toBeInTheDocument(),
    );
  });
});
