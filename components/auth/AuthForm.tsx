"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import { roles, vehicles, type Role } from "@/lib/shared/roles";
import { authClients } from "@/lib/client/auth-client";

export default function AuthForm({
  role,
  register = false,
}: {
  role: Role;
  register?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const account = roles[role];
  const other = roles[role === "rider" ? "captain" : "rider"];

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (field: string) => String(form.get(field) ?? "");
    const credentials = {
      email: text("email").trim(),
      password: text("password"),
    };
    setBusy(true);
    setError("");
    try {
      const profile = { ...credentials, name: text("name").trim() };
      const result = !register
        ? await authClients[role].signIn.email(credentials)
        : role === "captain"
          ? await authClients.captain.signUp.email({
              ...profile,
              vehicleType: text("vehicleType"),
              vehicleColor: text("vehicleColor").trim(),
              vehiclePlate: text("vehiclePlate").trim(),
              vehicleCapacity: Number(text("vehicleCapacity")),
            })
          : await authClients.rider.signUp.email(profile);
      if (result.error)
        throw new Error(result.error.message || "Could not sign in.");
      router.replace(account.home);
      router.refresh();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not connect. Please try again.",
      );
      setBusy(false);
    }
  }

  return (
    <section className="card auth-card">
      <h1>
        {register
          ? `Create a ${account.label.toLowerCase()} account`
          : `${account.label} sign in`}
      </h1>
      <form className="stack" onSubmit={submit}>
        {register && (
          <label>
            Full name
            <input
              name="name"
              autoComplete="name"
              minLength={3}
              maxLength={100}
              required
            />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete={register ? "new-password" : "current-password"}
            minLength={register ? 8 : undefined}
            required
          />
        </label>
        {register && role === "captain" && (
          <fieldset className="vehicle-fields">
            <legend>Vehicle details</legend>
            <label>
              Type
              <select name="vehicleType" defaultValue="" required>
                <option value="" disabled>
                  Choose a vehicle
                </option>
                {Object.entries(vehicles).map(([type, vehicle]) => (
                  <option value={type} key={type}>
                    {vehicle.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Color
              <input name="vehicleColor" maxLength={50} required />
            </label>
            <label>
              License plate
              <input
                name="vehiclePlate"
                minLength={3}
                maxLength={20}
                required
              />
            </label>
            <label>
              Seats
              <input
                name="vehicleCapacity"
                type="number"
                min="1"
                max="12"
                required
              />
            </label>
          </fieldset>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button disabled={busy}>
          {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
        </button>
      </form>
      <p>
        {register ? "Already have an account?" : "New to Rideway?"}{" "}
        <Link href={register ? account.login : account.signup}>
          {register ? "Sign in" : "Create an account"}
        </Link>
      </p>
      <Link
        className="switch-link"
        href={register ? other.signup : other.login}
      >
        Switch to {other.label.toLowerCase()}
      </Link>
    </section>
  );
}
