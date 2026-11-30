import {
  DocumentAction,
  RESOURCE_TYPE_CAPABILITIES,
  getResourceType,
  sanitizeSupportedActions,
} from "@/functions/lib/permission-types";

export type MemberDocRole = "editor" | "viewer";

/** Actions this file type can actually use in the product. */
export function capabilitiesForFileType(fileType: string): DocumentAction[] {
  return [...RESOURCE_TYPE_CAPABILITIES[getResourceType(fileType)]];
}

/** Expand coarse member ACL into allow-actions for the configure UI. */
export function actionsFromMemberRole(
  role: MemberDocRole,
  fileType: string,
): DocumentAction[] {
  const caps = capabilitiesForFileType(fileType);
  if (role === "editor") return caps;
  return caps.filter((a) => a === "view");
}

/**
 * Collapse allow-actions back to the document_permissions ACL level.
 * Editor grants every capability the file type supports (engine filters unsupported).
 */
export function memberRoleFromActions(allowActions: DocumentAction[]): MemberDocRole {
  return allowActions.includes("edit") || allowActions.includes("upload")
    ? "editor"
    : allowActions.includes("view")
      ? "viewer"
      : "editor";
}

/** Roles that make sense for a given file type in the member ACL UI. */
export function availableMemberRoles(fileType: string): MemberDocRole[] {
  const caps = capabilitiesForFileType(fileType);
  const roles: MemberDocRole[] = ["editor"];
  if (caps.includes("view")) roles.push("viewer");
  return roles;
}

export function sanitizeDraftActions(
  fileType: string,
  allowActions: DocumentAction[],
  denyActions: DocumentAction[],
): { allowActions: DocumentAction[]; denyActions: DocumentAction[] } {
  return {
    allowActions: sanitizeSupportedActions(fileType, allowActions),
    denyActions: sanitizeSupportedActions(fileType, denyActions),
  };
}
