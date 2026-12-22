"use server";
import { auth, cookie } from "@/server/access";
import { hosted } from "@/server/config";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
const field = (data: FormData, key: string) => String(data.get(key) ?? "");
export async function signIn(data: FormData) {
  const {
    data: { session },
  } = await auth().signInWithPassword({
    email: field(data, "email").trim(),
    password: field(data, "password"),
  });
  if (!session) redirect("/acceso?error=login");
  (await cookies()).set(cookie, session.access_token, {
    httpOnly: true,
    secure: hosted(),
    sameSite: "lax",
    path: "/",
    maxAge: session.expires_in,
  });
  redirect("/");
}
export async function signOut() {
  const jar = await cookies();
  const token = jar.get(cookie)?.value;
  if (token) await auth().admin.signOut(token, "local");
  jar.delete(cookie);
  redirect("/acceso");
}
export async function recover(data: FormData) {
  if (hosted()) redirect("/acceso");
  const result = await auth().resetPasswordForEmail(
    field(data, "email").trim(),
  );
  if (result.error && result.error.status !== 400)
    redirect("/acceso?mode=recover&error=request");
  redirect("/acceso?mode=reset");
}
export async function reset(data: FormData) {
  if (hosted()) redirect("/acceso");
  const provider = auth();
  const password = field(data, "password");
  if (password.length < 12) redirect("/acceso?mode=reset&error=reset");
  const {
    data: { session },
  } = await provider.verifyOtp({
    email: field(data, "email").trim(),
    token: field(data, "code").trim(),
    type: "recovery",
  });
  if (!session) redirect("/acceso?mode=reset&error=reset");
  const { error } = await provider.updateUser({ password });
  await provider.signOut();
  if (error) redirect("/acceso?mode=reset&error=reset");
  redirect("/acceso?changed=1");
}
