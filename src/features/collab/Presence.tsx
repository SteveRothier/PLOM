import { useTranslation } from "react-i18next";
import { useCollab } from "./DocumentCollab";

export function Presence() {
  const { t } = useTranslation();
  const collab = useCollab();
  const peers = collab?.peers ?? [];
  if (peers.length === 0) return null;
  return (
    <ul className="flex items-center" aria-label={t("collab.present")}>
      {peers.map((peer) => (
        <li key={peer.id} title={peer.name}>
          <span
            className="flex h-7 w-7 items-center justify-center rounded-full text-xs text-paper-raised"
            style={{ backgroundColor: peer.color }}
          >
            {peer.name.slice(0, 1).toUpperCase()}
          </span>
        </li>
      ))}
    </ul>
  );
}
