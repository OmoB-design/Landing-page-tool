"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { type FormEvent, useId, useState } from "react";

import { PersonMark } from "@/components/app/mark";
import { SkeletonMark, SkeletonText } from "@/components/app/skeletons";
import { toast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { avatarUrl } from "@/lib/account/avatar";
import { apiFetch } from "@/lib/api/client";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import {
  STAFF_ROLE_HINTS,
  STAFF_ROLE_LABELS,
  type StaffMember,
  type StaffRole,
  type StaffState,
  addStaffSchema,
  staffStateSchema,
} from "@/lib/validators/admin";

import { SettingsPage } from "./settings-page";
import { DANGER, ITEM, MENU, RowMenuButton, Status } from "./table-parts";

const KEY = ["admin", "staff"] as const;
const ROLES: StaffRole[] = ["admin", "staff"];
const TITLE = "Staff";
const DESCRIPTION =
  "Lander staff see what the AI costs and look after every workspace. Admins also manage staff and sign-ups.";

/**
 * Admin → Staff (B10.2a, D165; laid out as Members): one table of Lander staff (name and email,
 * role, when they were added and by whom). Admins add existing accounts by email, change others'
 * roles and take them off staff; nobody changes their own role or removes themself.
 */
export function AdminStaff({ initial }: { initial: StaffState }) {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: KEY,
    queryFn: () => apiFetch("/api/admin/staff", staffStateSchema),
    initialData: initial,
    // Stamped as old rather than now (no clock read while rendering), and not fetched again on
    // arrival: the server has just loaded it.
    initialDataUpdatedAt: 0,
    refetchOnMount: false,
    staleTime: 30_000,
  });
  const save = (next: StaffState) => queryClient.setQueryData(KEY, next);
  const admin = data.your_role === "admin";
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<StaffMember | null>(null);

  const role = useMutation({
    mutationFn: ({ member, next }: { member: StaffMember; next: StaffRole }) =>
      apiFetch(`/api/admin/staff/${member.user_id}`, staffStateSchema, {
        method: "PATCH",
        body: JSON.stringify({ role: next }),
      }),
    onSuccess: (next, { member, next: given }) => {
      save(next);
      toast.success(
        `${member.name} is now ${given === "admin" ? "an admin" : "staff"}`,
      );
    },
    onError: (error) => toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: (member: StaffMember) =>
      apiFetch(`/api/admin/staff/${member.user_id}`, staffStateSchema, {
        method: "DELETE",
      }),
    onSuccess: (next, member) => {
      setRemoving(null);
      save(next);
      toast.success(`${member.name} is no longer Lander staff`);
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <SettingsPage title={TITLE} description={DESCRIPTION}>
      <div className="flex flex-col gap-4">
        <StaffToolbar admin={admin} onAdd={() => setAdding(true)} />
        <Table className="min-w-120">
          <TableCaption className="sr-only">Lander staff</TableCaption>
          <StaffHead />
          <TableBody>
            {data.staff.map((member) => (
              <StaffRow
                key={member.user_id}
                member={member}
                admin={admin}
                busy={
                  (role.isPending &&
                    role.variables.member.user_id === member.user_id) ||
                  (remove.isPending &&
                    remove.variables.user_id === member.user_id)
                }
                onRole={(next) => role.mutate({ member, next })}
                onRemove={() => setRemoving(member)}
              />
            ))}
          </TableBody>
        </Table>
      </div>

      {admin ? (
        <AddStaffDialog open={adding} onOpenChange={setAdding} onAdded={save} />
      ) : null}

      <Dialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open && !remove.isPending) setRemoving(null);
        }}
      >
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{`Take ${removing?.name ?? ""} off staff?`}</DialogTitle>
            <DialogDescription>
              They stop seeing what the AI costs and lose the admin page at
              once. Their own workspaces stay as they are. You can add them
              again.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" size="sm" disabled={remove.isPending}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              variant="destructive"
              size="sm"
              disabled={remove.isPending}
              onClick={() => removing && remove.mutate(removing)}
            >
              {remove.isPending ? (
                <Spinner className="size-3.5" label="Removing" />
              ) : null}
              Take off staff
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SettingsPage>
  );
}

/** Who's staff on the left (as a count would be noise for a handful); Add staff for admins. */
function StaffToolbar({
  admin,
  onAdd,
  inert = false,
}: {
  admin: boolean;
  onAdd: () => void;
  inert?: boolean;
}) {
  return (
    <div
      className="flex min-h-7 items-center gap-2"
      inert={inert || undefined}
      aria-hidden={inert || undefined}
    >
      <p className="min-w-0 flex-1 text-type-caption-1 text-heading-05">
        {admin
          ? "Add someone who already has a Lander account."
          : "Only Lander admins can change who’s staff."}
      </p>
      {admin ? (
        <Button size="sm" className="shrink-0" onClick={onAdd}>
          Add staff
        </Button>
      ) : null}
    </div>
  );
}

function StaffHead() {
  return (
    <TableHeader>
      <TableRow>
        <TableHead scope="col">Name</TableHead>
        <TableHead scope="col" className="w-24">
          Role
        </TableHead>
        <TableHead scope="col" className="w-28">
          Added
        </TableHead>
        <TableHead scope="col" className="w-10">
          <span className="sr-only">Actions</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  );
}

function StaffRow({
  member,
  admin,
  busy,
  onRole,
  onRemove,
}: {
  member: StaffMember;
  admin: boolean;
  busy: boolean;
  onRole: (next: StaffRole) => void;
  onRemove: () => void;
}) {
  const hydrated = useHydrated();
  const added = hydrated
    ? format(new Date(member.added_at), "d MMM yyyy")
    : null;
  const by = member.added_by ? `Added by ${member.added_by}` : "Added by hand";
  return (
    <TableRow className="group/row h-12">
      <TableCell>
        <div className="flex min-w-0 items-center gap-2.5">
          <PersonMark
            name={member.name}
            src={avatarUrl(member.avatar_url)}
            className="size-6 font-sans text-type-caption-1"
          />
          <div className="min-w-0">
            <p className="truncate font-medium">
              {member.name}
              {member.you ? (
                <span className="font-normal text-heading-05"> (you)</span>
              ) : null}
            </p>
            <p className="truncate text-type-caption-1 text-heading-05">
              {member.email}
            </p>
          </div>
        </div>
      </TableCell>
      <TableCell className="text-heading-04">
        {STAFF_ROLE_LABELS[member.role]}
      </TableCell>
      <TableCell>
        <Status label={added ?? ""} when={added ? by : null} />
      </TableCell>
      <TableCell className="pr-3 text-right">
        {busy ? (
          <Spinner className="size-3.5" label="Saving" />
        ) : admin && !member.you ? (
          <DropdownMenu>
            <RowMenuButton label={member.name} />
            <DropdownMenuContent align="end" sideOffset={5} className={MENU}>
              <DropdownMenuLabel className="px-1 pt-1 pb-0.5 text-type-caption-2 font-medium text-heading-05">
                Role
              </DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={member.role}
                onValueChange={(next) => {
                  if (next !== member.role) onRole(next as StaffRole);
                }}
              >
                {ROLES.map((r) => (
                  <DropdownMenuRadioItem
                    key={r}
                    value={r}
                    checkClassName="size-3.5 text-icon-system"
                    className={cn(ITEM, "pr-6")}
                  >
                    {STAFF_ROLE_LABELS[r]}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator className="my-0.5" />
              <DropdownMenuItem className={DANGER} onSelect={onRemove}>
                Take off staff
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </TableCell>
    </TableRow>
  );
}

/** Add staff (admins): an existing account's email and a role, with each role's reach under it. */
function AddStaffDialog({
  open,
  onOpenChange,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdded: (next: StaffState) => void;
}) {
  const ids = { email: useId(), role: useId() };
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffRole>("staff");
  const [error, setError] = useState<string | null>(null);
  const add = useMutation({
    mutationFn: (values: { email: string; role: StaffRole }) =>
      apiFetch("/api/admin/staff", staffStateSchema, {
        method: "POST",
        body: JSON.stringify(values),
      }),
    onSuccess: (next, values) => {
      onAdded(next);
      onOpenChange(false);
      reset();
      toast.success(
        `${values.email} is now ${values.role === "admin" ? "an admin" : "staff"}`,
      );
    },
    onError: (failure) => setError(failure.message),
  });
  const reset = () => {
    setEmail("");
    setRole("staff");
    setError(null);
    add.reset();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = addStaffSchema.safeParse({ email, role });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the email.");
      return;
    }
    setError(null);
    add.mutate(parsed.data);
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && add.isPending) return;
        onOpenChange(next);
        if (!next) reset();
      }}
    >
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md">
        <form
          onSubmit={submit}
          noValidate
          aria-label="Add staff"
          className="flex flex-col"
        >
          <div className="flex flex-col gap-6 px-6 pt-6 pb-6">
            <div className="flex flex-col gap-1">
              <DialogTitle className="text-type-body-small font-medium text-heading-01">
                Add staff
              </DialogTitle>
              <DialogDescription className="text-type-caption-1 text-heading-05">
                They need a Lander account already. They see the admin page the
                next time they open Lander.
              </DialogDescription>
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={ids.email}
                className="text-type-caption-1 font-medium text-heading-02"
              >
                Email
              </label>
              <Input
                id={ids.email}
                type="email"
                autoComplete="off"
                spellCheck={false}
                placeholder="name@example.com"
                value={email}
                aria-invalid={error ? true : undefined}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (error) setError(null);
                }}
                className="h-8 px-2.5"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={ids.role}
                className="text-type-caption-1 font-medium text-heading-02"
              >
                Role
              </label>
              <Select
                value={role}
                onValueChange={(next) => setRole(next as StaffRole)}
              >
                <SelectTrigger
                  id={ids.role}
                  className="h-8 w-full text-heading-02"
                >
                  <SelectValue>{STAFF_ROLE_LABELS[role]}</SelectValue>
                </SelectTrigger>
                <SelectContent variant="menu">
                  {ROLES.map((r) => (
                    <SelectItem key={r} value={r} variant="menu">
                      {STAFF_ROLE_LABELS[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-type-caption-2 text-heading-05">
                {STAFF_ROLE_HINTS[role]}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 px-6 py-4 divider-t-half">
            {error ? (
              <p
                role="alert"
                className="min-w-0 flex-1 text-type-caption-1 font-medium text-text-danger"
              >
                {error}
              </p>
            ) : (
              <span className="flex-1" />
            )}
            <Button
              type="button"
              variant="outline"
              size="compact"
              disabled={add.isPending}
              onClick={() => {
                onOpenChange(false);
                reset();
              }}
            >
              Cancel
            </Button>
            <Button type="submit" size="compact" disabled={add.isPending}>
              {add.isPending ? (
                <Spinner className="size-3.5" label="Adding" />
              ) : null}
              Add
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Staff while it loads (D99): the toolbar line and the table's header, then two rows of shapes. */
export function AdminStaffSkeleton() {
  return (
    <SettingsPage title={TITLE} description={DESCRIPTION}>
      <div aria-hidden className="flex flex-col gap-4">
        <div className="flex min-h-7 items-center">
          <SkeletonText className="text-type-caption-1" width={240} />
        </div>
        <Table className="min-w-120">
          <StaffHead />
          <TableBody>
            {[120, 96].map((width) => (
              <TableRow key={width} className="h-12">
                <TableCell>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <SkeletonMark size={24} round />
                    <div className="flex min-w-0 flex-col">
                      <SkeletonText
                        className="text-type-body-small"
                        width={width}
                      />
                      <SkeletonText
                        className="text-type-caption-1"
                        width={width + 48}
                      />
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <SkeletonText className="text-type-body-small" width={40} />
                </TableCell>
                <TableCell>
                  <SkeletonText className="text-type-body-small" width={72} />
                </TableCell>
                <TableCell />
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </SettingsPage>
  );
}
