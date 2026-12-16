import { getSession } from "@/server/context";
import { UserMenuClient } from "./user-menu-client";

export async function UserMenu() {
  const session = await getSession();
  if (!session) return null;
  return <UserMenuClient name={session.user.name} email={session.user.email} />;
}
