import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";

export async function authorizeAdmin(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    return {
      error: NextResponse.json({ error: "Sign in to access administration." }, { status: 401 }),
    };
  }
  if (session.user.role !== "ADMIN" || session.user.status !== "active") {
    return {
      error: NextResponse.json({ error: "Administrator access is required." }, { status: 403 }),
    };
  }
  return { session };
}
