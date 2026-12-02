"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  FaArrowRight, FaCalendarAlt, FaCheckCircle, FaChevronDown, FaClipboardList, FaEnvelope, FaLock, FaUserPlus, FaCheck, FaChevronLeft, FaChevronRight, FaEye, FaEyeSlash, FaHome, FaPencilAlt,
  FaPlus, FaRegEnvelope, FaSave, FaSearch, FaStar, FaTimes, FaTrash,
  FaUser, FaUsers, FaUserShield,
} from "react-icons/fa";
import { Sidebar } from "@/app/admin/admin-components/Sidebar";
import { AdminHeader } from "@/app/admin/admin-components/AdminHeader";
import LoadingIndicator from "@/app/components/LoadingIndicator";
import { apiFetch } from "../../lib/api";

type Role = "user" | "master" | "admin" | "evaluator";

interface UserRow {
  id: number;
  full_name: string;
  email: string;
  role: string;
  created_at: string | null;
  is_self: boolean;
  track_id: number | null;
}

interface TrackOption {
  track_id: number;
  track_name: string;
}

const roleStyles = {
  admin: { badge: "bg-violet-100 text-violet-800", avatar: "bg-violet-100 text-violet-700", icon: FaStar, label: "Admin" },
  master: { badge: "bg-cyan-100 text-cyan-900", avatar: "bg-cyan-100 text-cyan-800", icon: FaUser, label: "Master" },
  evaluator: { badge: "bg-green-100 text-green-800", avatar: "bg-blue-100 text-blue-700", icon: FaUser, label: "Evaluator" },
  user: { badge: "bg-slate-100 text-slate-700", avatar: "bg-green-100 text-green-800", icon: FaUser, label: "User" },
};

function isKnownRole(role: string): role is Role {
  return Object.hasOwn(roleStyles, role);
}

function getRoleStyle(role: string) {
  if (isKnownRole(role)) return roleStyles[role];
  return { badge: "bg-slate-100 text-slate-700", avatar: "bg-slate-100 text-slate-600", icon: FaUser, label: role.trim() || "Unknown role" };
}

const roles = [
  ["all", "All"], ["admin", "Admins"], ["master", "Master"],
  ["evaluator", "Evaluators"], ["user", "Users"],
] as const;
const pageSize = 10;
const evaluatorField = "h-12 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-4 text-sm font-normal text-slate-900 shadow-xs placeholder:text-slate-500 focus-visible:border-blue-500 focus-visible:outline-2 focus-visible:outline-blue-500/25";
const paginationButton = "grid size-9 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:bg-blue-50 disabled:opacity-45";

export default function UsersAndRolesPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const stats = { total: users.length, admin: 0, master: 0, evaluator: 0, user: 0 };
  for (const { role } of users) {
    if (isKnownRole(role)) stats[role] += 1;
  }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | Role>("all");
  const [page, setPage] = useState(1);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState<Role | "">("user");
  const [editTrack, setEditTrack] = useState("");
  const [savingId, setSavingId] = useState<number | null>(null);

  const deleteDialog = useRef<HTMLDialogElement>(null);
  const deleteCancel = useRef<HTMLButtonElement>(null);
  const deletingRequest = useRef(false);
  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);
  const [finalDeleteStep, setFinalDeleteStep] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [deleteMessage, setDeleteMessage] = useState("");

  useEffect(() => {
    const element = deleteDialog.current;
    if (deleteTarget && element && !element.open) element.showModal();
    if (deleteTarget && finalDeleteStep) deleteCancel.current?.focus();
  }, [deleteTarget, finalDeleteStep]);

  const [showEvaluatorForm, setShowEvaluatorForm] = useState(false);
  const [creatingEvaluator, setCreatingEvaluator] = useState(false);
  const [tracks, setTracks] = useState<TrackOption[]>([]);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const passwordChecks = [
    { label: "At least 8 characters", met: Array.from(password).length >= 8 },
    { label: "An uppercase letter", met: /[A-Z]/.test(password) },
    { label: "A number", met: /[0-9]/.test(password) },
    { label: "At most 72 UTF-8 bytes", met: new TextEncoder().encode(password).length <= 72 },
  ];
  const passwordMeetsRequirements = passwordChecks.every(({ met }) => met);
  const [createError, setCreateError] = useState("");
  const [createMessage, setCreateMessage] = useState("");

  const token = () =>
    typeof window !== "undefined" ? localStorage.getItem("access_token") : null;

  const fetchUsers = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await apiFetch("/api/admin/users", { signal });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to load users");
      }
      const data = await res.json();
      if (!signal?.aborted) {
        setUsers(data.users || []);
        setTracks(data.tracks || []);
      }
    } catch (err) {
      if (!signal?.aborted) setError(err instanceof Error ? err.message : "Failed to load users");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) void fetchUsers(controller.signal);
    });
    return () => controller.abort();
  }, [fetchUsers]);

  const refreshUsers = () => {
    setLoading(true);
    setError(null);
    return fetchUsers();
  };

  const createEvaluator = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (creatingEvaluator || !passwordMeetsRequirements) return;
    const fields = new FormData(event.currentTarget);
    setCreatingEvaluator(true);
    setCreateError("");
    setCreateMessage("");
    try {
      const res = await apiFetch("/api/admin/users/evaluators", {
        method: "POST",
        body: JSON.stringify({ ...Object.fromEntries(fields), track_id: Number(fields.get("track_id")) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || "Could not create evaluator account.");
      setShowEvaluatorForm(false);
      setPassword("");
      setShowPassword(false);
      setCreateMessage("Evaluator account created. They can now sign in.");
      await refreshUsers();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Could not create evaluator account.");
    } finally {
      setCreatingEvaluator(false);
    }
  };

  // ===== Filtered list =====
  const filtered = useMemo(() => {
    return users.filter((u) => {
      const matchesSearch =
        u.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.email.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesRole = roleFilter === "all" || u.role === roleFilter;
      return matchesSearch && matchesRole;
    });
  }, [users, searchQuery, roleFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const offset = (currentPage - 1) * pageSize;
  const visible = filtered.slice(offset, offset + pageSize);

  // ===== Handlers =====
  const startEdit = (user: UserRow) => {
    setEditingId(user.id);
    setEditName(user.full_name);
    setEditRole(isKnownRole(user.role) ? user.role : "");
    setEditTrack(user.track_id?.toString() ?? "");
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditName("");
  };

  const saveEdit = async (id: number) => {
    if (!editRole) return;
    setSavingId(id);
    try {
      const res = await apiFetch(`/api/admin/users/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({
          full_name: editName,
          role: editRole,
          ...(editRole === "evaluator" ? { track_id: Number(editTrack) } : {}),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to update user");
      }
      const data = await res.json();
      setUsers((prev) =>
        prev.map((u) => (u.id === id ? { ...u, ...data.user, is_self: u.is_self } : u))
      );
      void refreshUsers();
      setEditingId(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update user");
    } finally {
      setSavingId(null);
    }
  };

  function requestDelete(user: UserRow) {
    if (user.is_self || deletingRequest.current) return;
    setDeleteError("");
    setDeleteMessage("");
    setFinalDeleteStep(false);
    setDeleteTarget(user);
  }

  async function deleteUser() {
    if (!deleteTarget || deleteTarget.is_self || !finalDeleteStep || deletingRequest.current) return;
    const user = deleteTarget;
    deletingRequest.current = true;
    setDeleting(true);
    setDeleteError("");
    try {
      const res = await apiFetch(`/api/admin/users/${user.id}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Could not delete the account.");
      }

      setUsers((items) => items.filter((item) => item.id !== user.id));
      setDeleteMessage(`${user.full_name}’s account was deleted.`);
      deleteDialog.current?.close();
      await refreshUsers();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Could not delete the account.");
    } finally {
      deletingRequest.current = false;
      setDeleting(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-[#fdfdfe] font-sans text-[#142044]">
      <div className="hidden md:block"><Sidebar /></div>

      <main className="flex min-w-0 flex-1 flex-col md:ml-64">
        <AdminHeader />

        <div className="mx-auto w-full max-w-[1700px] px-4 py-6 sm:px-7 xl:px-9 xl:py-8">
          <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-3 text-sm text-[#52618c]">
            <Link href="/dashboard" aria-label="Dashboard" className="rounded hover:text-blue-700">
              <FaHome aria-hidden />
            </Link>
            <span aria-hidden>/</span>
            <span aria-current="page">Users &amp; Roles</span>
          </nav>
          <header className="mb-4">
            <h1 className="text-3xl leading-tight font-bold tracking-tight sm:text-4xl">Users &amp; Roles</h1>
            <p className="mt-1 text-sm text-[#52618c] sm:text-base">Manage system accounts and their access levels.</p>
          </header>

          <button
            type="button"
            onClick={() => {
              setShowEvaluatorForm(!showEvaluatorForm);
              setCreateError("");
              setCreateMessage("");
              setPassword("");
              setShowPassword(false);
            }}
            disabled={creatingEvaluator}
            aria-expanded={showEvaluatorForm}
            className="mb-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
          >
            {showEvaluatorForm ? <><FaTimes aria-hidden /> Cancel</> : <><FaPlus aria-hidden /> Create evaluator</>}
          </button>
          {createMessage && <p role="status" className="mb-4 text-sm text-green-800">{createMessage}</p>}
          {showEvaluatorForm && (
            <form onSubmit={createEvaluator} aria-labelledby="create-evaluator-title"
              className="relative isolate mb-6 overflow-hidden rounded-[1.75rem] border border-blue-100 bg-linear-to-br from-white via-[#f9fbff] to-white p-5 shadow-lg shadow-blue-100/70 sm:p-8">
              <div aria-hidden className="pointer-events-none absolute -right-32 -bottom-32 -z-10 h-56 w-[30rem] -rotate-12 rounded-[50%] bg-blue-100/60">
                <div className="absolute -right-8 -bottom-4 h-56 w-80 rounded-[50%] bg-blue-300/40" />
                <div className="absolute -right-12 -bottom-9 h-56 w-64 rounded-[50%] bg-blue-400/35" />
              </div>
              <header className="relative flex items-center gap-4 overflow-hidden border-b border-blue-100 pb-6 sm:gap-6">
                <div className="grid size-14 shrink-0 place-items-center rounded-full bg-linear-to-br from-blue-100 to-blue-200 text-2xl text-blue-600 sm:size-20 sm:text-3xl">
                  <FaUserPlus aria-hidden />
                </div>
                <div className="relative z-10 lg:pr-36">
                  <h2 id="create-evaluator-title" className="text-2xl font-bold tracking-tight text-[#142044] sm:text-3xl">Create an Account</h2>
                  <p className="mt-1 text-sm text-slate-600 sm:text-base">Enter the evaluator’s details and choose their scientific track.</p>
                </div>
                <div aria-hidden className="pointer-events-none absolute right-4 bottom-[-1.5rem] hidden h-32 w-36 lg:block">
                  <div className="absolute inset-0 -rotate-12 rounded-[45%] bg-blue-100/70" />
                  <div className="absolute right-6 bottom-2 grid h-29 w-22 rotate-12 content-start gap-2 rounded-xl border-2 border-blue-300 bg-white p-3 shadow-md shadow-blue-200/80">
                    <span className="grid size-9 place-items-center rounded-full bg-linear-to-br from-blue-400 to-blue-700 text-white"><FaUser /></span>
                    <span className="h-1.5 rounded-full bg-blue-200" />
                    <span className="h-1.5 w-4/5 rounded-full bg-blue-100" />
                    <span className="h-1.5 w-3/5 rounded-full bg-blue-100" />
                  </div>
                  <span className="absolute right-2 bottom-7 grid size-10 place-items-center rounded-full bg-linear-to-br from-sky-400 to-blue-700 text-white shadow-md"><FaPlus /></span>
                </div>
              </header>
              <div className="mt-6 grid gap-5 lg:grid-cols-3 xl:gap-x-8">
                <label className="grid min-w-0 gap-2 text-sm font-semibold">
                  <span className="flex items-center gap-2"><FaUser aria-hidden className="text-blue-600" />Full name</span>
                  <input name="full_name" required maxLength={100} autoComplete="off" placeholder="Enter full name" className={evaluatorField} />
                </label>
                <label className="grid min-w-0 gap-2 text-sm font-semibold">
                  <span className="flex items-center gap-2"><FaEnvelope aria-hidden className="text-blue-600" />Email</span>
                  <input name="email" type="email" required maxLength={100} autoComplete="off" placeholder="Enter email address" className={evaluatorField} />
                </label>
                <label className="grid min-w-0 gap-2 text-sm font-semibold">
                  <span className="flex items-center gap-2"><FaClipboardList aria-hidden className="text-blue-600" />Assigned scientific track</span>
                  <span className="relative">
                    <select name="track_id" required defaultValue="" disabled={!tracks.length}
                      className={evaluatorField + " appearance-none truncate pr-10 disabled:bg-slate-50"}>
                      <option value="">{loading ? "Loading tracks…" : tracks.length ? "Choose a track" : "No tracks available"}</option>
                      {tracks.map((track) => <option key={track.track_id} value={track.track_id}>{track.track_name}</option>)}
                    </select>
                    <FaChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-4 size-3 -translate-y-1/2 text-blue-950" />
                  </span>
                </label>
                <div className="grid min-w-0 gap-2 lg:col-span-3">
                  <label htmlFor="evaluator-password" className="flex items-center gap-2 text-sm font-semibold">
                    <FaLock aria-hidden className="text-blue-600" />Password
                  </label>
                  <div className="relative">
                    <input id="evaluator-password" name="password" type={showPassword ? "text" : "password"}
                      required autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)}
                      placeholder="Create a password" aria-describedby="evaluator-password-checks" className={evaluatorField + " pr-12"} />
                    <button type="button" onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute inset-y-0 right-1 grid w-10 place-items-center rounded-lg text-slate-500 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-blue-600">
                      {showPassword ? <FaEye aria-hidden /> : <FaEyeSlash aria-hidden />}
                    </button>
                  </div>
                  <div id="evaluator-password-checks" className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl bg-[#eaf0fd] px-4 py-3 text-sm">
                    <p className="flex items-center gap-2 font-semibold text-cyan-950">
                      <FaUserShield aria-hidden className="text-cyan-600" />
                      <span role="status">{passwordMeetsRequirements ? "Password meets requirements" : "Password requirements"}</span>
                    </p>
                    <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs sm:text-sm">
                      {passwordChecks.map(({ label, met }) => (
                        <li key={label} className={"flex items-center gap-1.5 sm:border-l sm:border-blue-200 sm:pl-4 " + (met ? "text-green-800" : "text-slate-600")}>
                          <span className="sr-only">{met ? "Met: " : "Pending: "}</span>
                          <FaCheckCircle aria-hidden className={met ? "text-green-700" : "text-slate-400"} />
                          {label}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
              {createError && <p role="alert" className="mt-3 text-sm text-red-700">{createError}</p>}
              <button type="submit" disabled={creatingEvaluator || !tracks.length || !passwordMeetsRequirements}
                className="mt-6 inline-flex min-h-12 items-center gap-3 rounded-2xl bg-linear-to-br from-[#2885ff] via-[#175de9] to-[#3a4ddd] px-5 text-sm font-semibold text-white shadow-md shadow-blue-200 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60 sm:px-7">
                <FaUserPlus aria-hidden />
                {creatingEvaluator ? "Creating account…" : "Create account"}
                <FaArrowRight aria-hidden />
              </button>
            </form>
          )}

          <div aria-label="Account totals" aria-busy={loading} className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            <StatCard label="Total Users" value={stats.total} loading={loading} icon={FaUsers} color="bg-blue-100 text-blue-700" />
            <StatCard label="Admins" value={stats.admin} loading={loading} icon={FaUserShield} color="bg-violet-100 text-violet-700" />
            <StatCard label="Master" value={stats.master} loading={loading} icon={FaUser} color="bg-cyan-100 text-cyan-800" />
            <StatCard label="Evaluators" value={stats.evaluator} loading={loading} icon={FaCheck} color="bg-green-100 text-green-700" />
            <StatCard label="Regular Users" value={stats.user} loading={loading} icon={FaUsers} color="bg-orange-100 text-orange-700" />
          </div>

          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Filter by role" className="flex flex-wrap items-center gap-2">
              {roles.map(([role, label]) => (
                <button
                  key={role}
                  type="button"
                  aria-pressed={roleFilter === role}
                  onClick={() => { setRoleFilter(role); setPage(1); }}
                  className={"rounded-full px-4 py-2 text-sm font-medium transition-colors " + (roleFilter === role
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 text-[#142044] hover:bg-slate-200")}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64 xl:w-72">
              <FaSearch aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#52618c]" />
              <input
                type="search"
                aria-label="Search by name or email"
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
                placeholder="Search by name or email…"
                className="h-10 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-10 text-sm placeholder:text-[#61749d]"
              />
            </div>
          </div>

          {deleteMessage && <p role="status" className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-800">{deleteMessage}</p>}

          {/* Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            {loading ? (
              <div role="status" className="p-12 text-center text-sm text-slate-600">Loading users…</div>
            ) : error ? (
              <div role="alert" className="p-12 text-center text-sm text-red-700">{error}</div>
            ) : (
              <table className="w-full min-w-[750px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-[#46567e] uppercase tracking-wide">
                    <th scope="col" className="px-6 py-4">Name</th>
                    <th scope="col" className="px-6 py-4">Email</th>
                    <th scope="col" className="px-6 py-4">Role</th>
                    <th scope="col" className="px-6 py-4">Created</th>
                    <th scope="col" className="px-6 py-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                        No users found.
                      </td>
                    </tr>
                  ) : (
                    visible.map((user) => {
                      const isEditing = editingId === user.id;
                      return (
                        <tr key={user.id} className="hover:bg-slate-50/70">
                          {/* Name */}
                          <td className="px-6 py-3">
                            {isEditing ? (
                              <input
                                aria-label="Full name"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                              />
                            ) : (
                              <div className="flex items-center gap-3">
                                <span aria-hidden className={"grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold uppercase " + getRoleStyle(user.role).avatar}>
                                  {user.full_name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("") || "?"}
                                </span>
                                <span className="font-medium">{user.full_name}</span>
                                {user.is_self && (
                                  <span className="text-[10px] bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-bold">
                                    YOU
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Email */}
                          <td className="px-6 py-3">
                            <span className="flex items-center gap-2.5">
                              <FaRegEnvelope aria-hidden className="shrink-0 text-[#52618c]" />
                              <span className="wrap-break-word">{user.email}</span>
                            </span>
                          </td>

                          {/* Role */}
                          <td className="px-6 py-3">
                            {isEditing ? (
                              <div className="grid gap-2">
                                <select
                                  aria-label="Role"
                                  value={editRole}
                                  onChange={(e) => setEditRole(e.target.value as Role | "")}
                                  disabled={user.is_self}
                                  className="px-2 py-1 border border-gray-300 rounded text-sm bg-white disabled:bg-gray-100"
                                >
                                  <option value="" disabled>Choose a valid role</option>
                                  <option value="user">User</option>
                                  <option value="master">Master</option>
                                  <option value="evaluator">Evaluator</option>
                                  <option value="admin">Admin</option>
                                </select>
                                {editRole === "evaluator" && (
                                  <select aria-label="Assigned scientific track" value={editTrack}
                                    onChange={(event) => setEditTrack(event.target.value)}
                                    className="w-full max-w-64 rounded border border-gray-300 bg-white px-2 py-1 text-sm">
                                    <option value="">{tracks.length ? "Choose a track" : "No tracks available"}</option>
                                    {tracks.map((track) => (
                                      <option key={track.track_id} value={track.track_id}>{track.track_name}</option>
                                    ))}
                                  </select>
                                )}
                              </div>
                            ) : (
                              <>
                                <RoleBadge role={user.role} />
                                {user.role === "evaluator" && (
                                  <p className="mt-1 text-xs text-slate-600">
                                    {tracks.find((track) => track.track_id === user.track_id)?.track_name ?? "No track assigned"}
                                  </p>
                                )}
                              </>
                            )}
                          </td>

                          {/* Created */}
                          <td className="px-6 py-3">
                            {user.created_at ? (
                              <span className="flex items-center gap-2.5 whitespace-nowrap tabular-nums">
                                <FaCalendarAlt aria-hidden className="shrink-0 text-[#52618c]" />
                                {user.created_at}
                              </span>
                            ) : "—"}
                          </td>

                          {/* Actions */}
                          <td className="px-6 py-3">
                            <div className="flex items-center justify-center gap-2">
                              {isEditing ? (
                                <>
                                  <button
                                    onClick={() => saveEdit(user.id)}
                                    disabled={savingId === user.id || !editRole || (editRole === "evaluator" && !editTrack)}
                                    className="p-2 rounded bg-green-50 text-green-700 hover:bg-green-100 disabled:opacity-50"
                                    title="Save"
                                  >
                                    <FaSave className="text-xs" />
                                  </button>
                                  <button
                                    onClick={cancelEdit}
                                    className="p-2 rounded bg-gray-100 text-gray-600 hover:bg-gray-200"
                                    title="Cancel"
                                  >
                                    <FaTimes className="text-xs" />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => startEdit(user)}
                                    aria-label={"Edit " + user.full_name}
                                    className="grid size-9 place-items-center rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100"
                                    title="Edit"
                                  >
                                    <FaPencilAlt aria-hidden className="text-xs" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-haspopup="dialog"
                                    aria-label={`Delete ${user.full_name}`}
                                    onClick={() => requestDelete(user)}
                                    disabled={user.is_self}
                                    className={`grid size-9 place-items-center rounded-xl ${
                                      user.is_self
                                        ? "bg-gray-100 text-gray-300 cursor-not-allowed"
                                        : "bg-red-50 text-red-700 hover:bg-red-100"
                                    }`}
                                    title={user.is_self ? "You cannot delete yourself" : "Delete"}
                                  >
                                    <FaTrash className="text-xs" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}

          </div>

          {!loading && !error && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-[#52618c]">
              <p aria-live="polite">
                Showing {visible.length ? (offset + 1) + "–" + (offset + visible.length) : 0} of {filtered.length} users
              </p>
              <nav aria-label="User pages" className="flex items-center gap-2">
                <button type="button" aria-label="Previous page" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)} className={paginationButton}>
                  <FaChevronLeft aria-hidden className="size-3" />
                </button>
                <span aria-label={"Page " + currentPage + " of " + pageCount} aria-current="page" className="grid size-9 place-items-center rounded-xl border border-blue-200 bg-blue-50 font-semibold text-blue-700">{currentPage}</span>
                <button type="button" aria-label="Next page" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)} className={paginationButton}>
                  <FaChevronRight aria-hidden className="size-3" />
                </button>
              </nav>
            </div>
          )}
        </div>
        <dialog
          ref={deleteDialog}
          aria-labelledby="delete-user-title"
          aria-describedby="delete-user-description"
          onCancel={(event) => { if (deletingRequest.current) event.preventDefault(); }}
          onClose={() => { setDeleteTarget(null); setFinalDeleteStep(false); setDeleteError(""); }}
          className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border-t-4 border-rose-700 bg-white p-6 text-[#0B2A4A] shadow-2xl backdrop:bg-[#061F39]/65 backdrop:backdrop-blur-sm"
        >
          <div className="mb-4 grid size-10 place-items-center rounded-xl bg-rose-50 text-rose-800">
            <FaTrash aria-hidden="true" />
          </div>
          <h2 id="delete-user-title" className="text-xl font-bold">{finalDeleteStep ? "Confirm account deletion" : "Delete this user?"}</h2>
          {deleteTarget && (
            <div className="mt-3 space-y-2 text-sm">
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="wrap-break-word font-semibold">{deleteTarget.full_name}</p>
                <p className="wrap-break-word text-slate-600">{deleteTarget.email}</p>
              </div>
              <p id="delete-user-description" className="text-slate-600">
                {finalDeleteStep
                  ? "This permanently removes the account. Select Delete user to confirm."
                  : "Review the account details before continuing to the final confirmation."}
              </p>
            </div>
          )}
          {deleting && <LoadingIndicator label="Deleting user…" className="mt-4 text-sm font-semibold" />}
          {deleteError && <p role="alert" className="mt-4 text-sm text-rose-800">{deleteError}</p>}
          <div className={`mt-6 flex flex-wrap gap-2 text-sm font-semibold ${finalDeleteStep ? "flex-row-reverse justify-start" : "justify-end"}`}>
            <button ref={deleteCancel} type="button" disabled={deleting} onClick={() => deleteDialog.current?.close()} className="rounded-lg border border-slate-200 px-4 py-2 hover:bg-slate-50 disabled:opacity-60">
              Cancel
            </button>
            {finalDeleteStep ? (
              <button key="delete" type="button" disabled={deleting} onClick={() => void deleteUser()} className="rounded-lg bg-rose-800 px-4 py-2 text-white hover:bg-rose-900 disabled:opacity-60">
                {deleting ? "Deleting…" : "Delete user"}
              </button>
            ) : (
              <button key="continue" type="button" onClick={() => setFinalDeleteStep(true)} className="rounded-lg bg-[#0B2A4A] px-4 py-2 text-white hover:bg-[#163F59]">
                Continue
              </button>
            )}
          </div>
        </dialog>
      </main>
    </div>
  );
}

function RoleBadge({ role }: { role: string }) {
  const { badge, icon: Icon, label } = getRoleStyle(role);
  return (
    <span className={"inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold " + badge}>
      <Icon aria-hidden /> {label}
    </span>
  );
}

function StatCard({ label, value, loading, color, icon: Icon }: {
  label: string;
  value: number;
  loading: boolean;
  color: string;
  icon: typeof FaUser;
}) {
  return (
    <div className="flex min-h-20 items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3 py-3 shadow-sm 2xl:gap-4 2xl:px-4">
      <span className={"grid size-10 shrink-0 place-items-center rounded-full sm:size-11 2xl:size-12 " + color}>
        <Icon aria-hidden className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-sm leading-tight text-[#46567e]">{label}</p>
        <p className="mt-1.5 text-2xl leading-none font-bold tabular-nums">{loading ? "—" : value.toLocaleString()}</p>
      </div>
    </div>
  );
}
