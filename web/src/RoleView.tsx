import type { Role } from "@warmline/shared";
import { RolePicker } from "./components/RolePicker.js";
import { CollectionView } from "./views/collection/CollectionView.js";
import { OrganizerView } from "./views/organizer/OrganizerView.js";
import { RunnerView } from "./views/runner/RunnerView.js";
import { ShelterView } from "./views/shelter/ShelterView.js";

interface RoleViewProps {
  role: Role | null;
  onPickRole?: (role: Role) => void;
}

/** Render the view for a resolved role, or the role picker when it is null. */
export function RoleView({ role, onPickRole }: RoleViewProps) {
  switch (role) {
    case "collection":
      return <CollectionView />;
    case "shelter":
      return <ShelterView />;
    case "runner":
      return <RunnerView />;
    case "organizer":
      return <OrganizerView />;
    default:
      return <RolePicker onPick={onPickRole} />;
  }
}
