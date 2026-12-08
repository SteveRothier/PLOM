export type MemberRole = "owner" | "editor" | "reader";

export type Visibility = "private" | "invited" | "link";

export type SaveStatus = "saving" | "saved" | "offline" | "error";

export type DocumentRecord = {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  visibility: Visibility;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  role: MemberRole;
};
