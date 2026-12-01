import { redirect } from "next/navigation";
import { getSession, homePathForRole } from "@/lib/session";

export default async function HomePage() {
  // "/" sends everyone to their role home — or to /login when signed out.
  const session = await getSession();
  redirect(session ? homePathForRole(session.role) : "/login");
}
