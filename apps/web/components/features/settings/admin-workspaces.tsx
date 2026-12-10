"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { format } from "date-fns";
import { type FormEvent, useEffect, useId, useState } from "react";

import { formatCost } from "@/components/app/row-meta";
import { SkeletonText } from "@/components/app/skeletons";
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
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { apiFetch } from "@/lib/api/client";
import { useHydrated } from "@/lib/use-hydrated";
import {
  type AdminWorkspace,
  type WorkspaceFilter,
  type WorkspacesState,
  adminWorkspaceSchema,
  dollars,
  parseDollars,
  signupStateSchema,
  workspacesStateSchema,
} from "@/lib/validators/admin";

import { AdminRow, Figures, StateDot } from "./admin-parts";
import { SettingsDivider, SettingsPage } from "./settings-page";
import { ITEM, MENU, RowMenuButton, SearchField } from "./table-parts";

const KEY = ["admin", "workspaces"] as const;
const TITLE = "Workspaces";
const DESCRIPTION =
  "Every workspace on Lander: let waiting ones in and set daily AI limits. Only Lander staff see this.";
const FILTERS: { value: WorkspaceFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "waiting", label: "Waiting" },
];
const SIGNUP_HINT_OPEN = "Anyone can sign up and start building at once.";
const SIGNUP_HINT_WAITLIST =
  "New workspaces wait here until someone lets them in. Invited people still join at once.";

/** The search as typed, a quarter second after typing stops. */
function useSettled(value: string, ms = 250) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/** "$20 default", "No limit", "$50": a workspace's daily AI limit. */
function limitLabel(own: number | null, fallback: number) {
  const value = own ?? fallback;
  const text = value > 0 ? dollars(value) : "No limit";
  return own === null ? { text, isDefault: true } : { text, isDefault: false };
}

/**
 * Admin → Workspaces (B10.2a, D165): Lander's totals today, the sign-up switch (admins change it),
 * then every workspace, waiting ones first, with its owner, members, pages this month, AI spend
 * today, daily AI limit and state. A row's ⋯ lets a waiting workspace in or sets its limit.
 */
export function AdminWorkspaces({ initial }: { initial: WorkspacesState }) {
  const queryClient = useQueryClient();
  const switchId = useId();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<WorkspaceFilter>("all");
  const [closing, setClosing] = useState(false);
  const [limiting, setLimiting] = useState<AdminWorkspace | null>(null);
  const q = useSettled(search.trim());
  const first = filter === "all" && q === "";
  const { data } = useQuery({
    queryKey: [...KEY, filter, q],
    queryFn: () =>
      apiFetch(
        `/api/admin/workspaces?${new URLSearchParams({ status: filter, q })}`,
        workspacesStateSchema,
      ),
    initialData: first ? initial : undefined,
    // Stamped as old rather than now (no clock read while rendering), and not fetched again on
    // arrival: the server has just loaded it.
    initialDataUpdatedAt: 0,
    refetchOnMount: false,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
  const state = data ?? initial;
  const admin = state.your_role === "admin";

  /** A changed workspace, into every list that shows it; then the totals again. */
  const saveRow = (row: AdminWorkspace) => {
    queryClient.setQueriesData<WorkspacesState>({ queryKey: KEY }, (old) =>
      old
        ? {
            ...old,
            workspaces: old.workspaces.map((w) => (w.id === row.id ? row : w)),
          }
        : old,
    );
    void queryClient.invalidateQueries({ queryKey: KEY });
  };

  const signup = useMutation({
    mutationFn: (open: boolean) =>
      apiFetch("/api/admin/signup", signupStateSchema, {
        method: "PATCH",
        body: JSON.stringify({ signup_open: open }),
      }),
    onSuccess: ({ signup_open }) => {
      setClosing(false);
      queryClient.setQueriesData<WorkspacesState>({ queryKey: KEY }, (old) =>
        old ? { ...old, signup_open } : old,
      );
      toast.success(
        signup_open ? "Sign-up is open" : "New sign-ups go on the waitlist",
      );
    },
    onError: (error) => toast.error(error.message),
  });
  const letIn = useMutation({
    mutationFn: (workspace: AdminWorkspace) =>
      apiFetch(
        `/api/admin/workspaces/${workspace.id}/let-in`,
        adminWorkspaceSchema,
        { method: "POST" },
      ),
    onSuccess: (row) => {
      saveRow(row);
      toast.success(`${row.name} is in`, {
        description: "It can start building now.",
      });
    },
    onError: (error) => toast.error(error.message),
  });

  const { totals } = state;
  const rows = state.workspaces;
  const empty = q
    ? `No workspace matches “${q}”`
    : filter === "waiting"
      ? "No one is waiting"
      : "No workspaces yet";

  return (
    <SettingsPage title={TITLE} description={DESCRIPTION} wide>
      <Figures
        label="Across Lander"
        items={[
          {
            label: "AI spend today",
            value: formatCost(totals.spend_today_usd),
          },
          { label: "Workspaces", value: totals.workspaces },
          { label: "Waiting", value: totals.waiting },
          { label: "Pages this month", value: totals.pages_this_month },
        ]}
      />
      <section className="flex flex-col gap-4">
        <h2 className="text-type-body-small font-medium text-heading-01">
          Sign-ups
        </h2>
        <AdminRow
          label={state.signup_open ? "Open" : "Waitlist"}
          htmlFor={switchId}
          hint={
            <>
              {state.signup_open ? SIGNUP_HINT_OPEN : SIGNUP_HINT_WAITLIST}
              {admin ? null : " Only Lander admins can change this."}
            </>
          }
        >
          <Switch
            id={switchId}
            aria-label="Sign-up open"
            checked={state.signup_open}
            disabled={!admin || signup.isPending}
            onCheckedChange={(open) =>
              open ? signup.mutate(true) : setClosing(true)
            }
          />
        </AdminRow>
      </section>
      <SettingsDivider />
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <SearchField
            label="Search workspaces"
            value={search}
            onChange={setSearch}
          />
          <FilterSelect value={filter} onChange={setFilter} />
        </div>
        <Table className="min-w-180">
          <TableCaption className="sr-only">
            Workspaces on Lander, waiting ones first
          </TableCaption>
          <WorkspacesHead />
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="py-12 text-center text-heading-05"
                >
                  {empty}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((workspace) => (
                <WorkspaceRow
                  key={workspace.id}
                  workspace={workspace}
                  fallbackLimit={state.default_daily_ai_limit_usd}
                  busy={letIn.isPending && letIn.variables.id === workspace.id}
                  onLetIn={() => letIn.mutate(workspace)}
                  onLimit={() => setLimiting(workspace)}
                />
              ))
            )}
          </TableBody>
        </Table>
        {state.matching > rows.length ? (
          <p className="text-type-caption-1 text-heading-05">
            {`Showing the first ${rows.length} of ${state.matching}. Search to find the rest.`}
          </p>
        ) : null}
      </div>

      <Dialog
        open={closing}
        onOpenChange={(open) => {
          if (!open && !signup.isPending) setClosing(false);
        }}
      >
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Put new sign-ups on the waitlist?</DialogTitle>
            <DialogDescription>
              People can still sign up, but their workspaces start nothing until
              someone lets them in here. Invited people still join at once.
              Workspaces already in stay in.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" size="sm" disabled={signup.isPending}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              size="sm"
              disabled={signup.isPending}
              onClick={() => signup.mutate(false)}
            >
              {signup.isPending ? (
                <Spinner className="size-3.5" label="Saving" />
              ) : null}
              Use the waitlist
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <LimitDialog
        workspace={limiting}
        fallback={state.default_daily_ai_limit_usd}
        onClose={() => setLimiting(null)}
        onSaved={saveRow}
      />
    </SettingsPage>
  );
}

function FilterSelect({
  value,
  onChange,
  inert = false,
}: {
  value: WorkspaceFilter;
  onChange: (next: WorkspaceFilter) => void;
  inert?: boolean;
}) {
  return (
    <Select
      value={value}
      onValueChange={(next) => onChange(next as WorkspaceFilter)}
      disabled={inert}
    >
      <SelectTrigger size="sm" aria-label="Show" className="w-28">
        <SelectValue>
          {FILTERS.find((option) => option.value === value)?.label}
        </SelectValue>
      </SelectTrigger>
      <SelectContent variant="menu" className="min-w-36">
        {FILTERS.map((option) => (
          <SelectItem key={option.value} value={option.value} variant="menu">
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function WorkspacesHead() {
  return (
    <TableHeader>
      <TableRow>
        <TableHead scope="col">Workspace</TableHead>
        <TableHead scope="col" className="w-20">
          Members
        </TableHead>
        <TableHead scope="col" className="w-20">
          Pages<span className="sr-only"> this month</span>
        </TableHead>
        <TableHead scope="col" className="w-24">
          AI today
        </TableHead>
        <TableHead scope="col" className="w-28">
          Daily limit
        </TableHead>
        <TableHead scope="col" className="w-24">
          State
        </TableHead>
        <TableHead scope="col" className="w-10">
          <span className="sr-only">Actions</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  );
}

function WorkspaceRow({
  workspace,
  fallbackLimit,
  busy,
  onLetIn,
  onLimit,
}: {
  workspace: AdminWorkspace;
  fallbackLimit: number;
  busy: boolean;
  onLetIn: () => void;
  onLimit: () => void;
}) {
  const hydrated = useHydrated();
  const waiting = workspace.waitlisted_at !== null;
  const limit = limitLabel(workspace.daily_ai_limit_usd, fallbackLimit);
  const since =
    hydrated && workspace.waitlisted_at
      ? `Since ${format(new Date(workspace.waitlisted_at), "d MMM, HH:mm")}`
      : null;
  return (
    <TableRow className="group/row h-12">
      <TableCell>
        <div className="min-w-0">
          <p className="truncate font-medium">{workspace.name}</p>
          <p className="truncate text-type-caption-1 text-heading-05">
            {workspace.owner_email ?? "No owner"}
          </p>
        </div>
      </TableCell>
      <TableCell className="text-heading-04 tabular-nums">
        {workspace.members}
      </TableCell>
      <TableCell className="text-heading-04 tabular-nums">
        {workspace.pages_this_month}
      </TableCell>
      <TableCell className="text-heading-04 tabular-nums">
        {formatCost(workspace.spend_today_usd)}
      </TableCell>
      <TableCell className="text-heading-04 tabular-nums">
        {limit.text}
        {limit.isDefault ? (
          <span className="text-heading-05"> default</span>
        ) : null}
      </TableCell>
      <TableCell>
        {since ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span>
                <StateDot waiting={waiting} />
                <span className="sr-only">{`, ${since}`}</span>
              </span>
            </TooltipTrigger>
            <TooltipContent>{since}</TooltipContent>
          </Tooltip>
        ) : (
          <StateDot waiting={waiting} />
        )}
      </TableCell>
      <TableCell className="pr-3 text-right">
        {busy ? (
          <Spinner className="size-3.5" label="Saving" />
        ) : (
          <DropdownMenu>
            <RowMenuButton label={workspace.name} />
            <DropdownMenuContent align="end" sideOffset={5} className={MENU}>
              {waiting ? (
                <DropdownMenuItem className={ITEM} onSelect={onLetIn}>
                  Let in
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem className={ITEM} onSelect={onLimit}>
                Daily AI limit…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </TableCell>
    </TableRow>
  );
}

type LimitChoice = "default" | "amount" | "none";

/**
 * A workspace's daily AI limit (D161): the default, an amount, or none. Paid steps stop for the
 * rest of the day (UTC) once its AI spend reaches it.
 */
function LimitDialog({
  workspace,
  fallback,
  onClose,
  onSaved,
}: {
  workspace: AdminWorkspace | null;
  fallback: number;
  onClose: () => void;
  onSaved: (row: AdminWorkspace) => void;
}) {
  return (
    <Dialog
      open={workspace !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md">
        {workspace ? (
          <LimitForm
            key={workspace.id}
            workspace={workspace}
            fallback={fallback}
            onClose={onClose}
            onSaved={onSaved}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function LimitForm({
  workspace,
  fallback,
  onClose,
  onSaved,
}: {
  workspace: AdminWorkspace;
  fallback: number;
  onClose: () => void;
  onSaved: (row: AdminWorkspace) => void;
}) {
  const ids = { choice: useId(), amount: useId() };
  const own = workspace.daily_ai_limit_usd;
  const [choice, setChoice] = useState<LimitChoice>(
    own === null ? "default" : own === 0 ? "none" : "amount",
  );
  const [amount, setAmount] = useState(own && own > 0 ? String(own) : "");
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (limit: number | null) =>
      apiFetch(`/api/admin/workspaces/${workspace.id}`, adminWorkspaceSchema, {
        method: "PATCH",
        body: JSON.stringify({ daily_ai_limit_usd: limit }),
      }),
    onSuccess: (row) => {
      onSaved(row);
      onClose();
      toast.success(`Daily AI limit saved for ${row.name}`);
    },
    onError: (failure) => setError(failure.message),
  });
  const choices: { value: LimitChoice; label: string }[] = [
    {
      value: "default",
      label: `Default (${fallback > 0 ? dollars(fallback) : "no limit"})`,
    },
    { value: "amount", label: "An amount" },
    { value: "none", label: "No limit" },
  ];
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (choice !== "amount") {
      save.mutate(choice === "none" ? 0 : null);
      return;
    }
    const value = parseDollars(amount);
    if (value === null || value <= 0 || value > 10_000) {
      setError("Enter an amount between $0.01 and $10,000.");
      return;
    }
    setError(null);
    save.mutate(value);
  };
  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label="Daily AI limit"
      className="flex flex-col"
    >
      <div className="flex flex-col gap-6 px-6 pt-6 pb-6">
        <div className="flex flex-col gap-1">
          <DialogTitle className="text-type-body-small font-medium text-heading-01">
            {`Daily AI limit for ${workspace.name}`}
          </DialogTitle>
          <DialogDescription className="text-type-caption-1 text-heading-05">
            {`Paid steps stop for the rest of the day (UTC) once its AI spend reaches this. Spent today: ${formatCost(workspace.spend_today_usd)}.`}
          </DialogDescription>
        </div>
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={ids.choice}
            className="text-type-caption-1 font-medium text-heading-02"
          >
            Limit
          </label>
          <Select
            value={choice}
            onValueChange={(next) => {
              setChoice(next as LimitChoice);
              setError(null);
            }}
          >
            <SelectTrigger
              id={ids.choice}
              className="h-8 w-full text-heading-02"
            >
              <SelectValue>
                {choices.find((c) => c.value === choice)?.label}
              </SelectValue>
            </SelectTrigger>
            <SelectContent variant="menu">
              {choices.map((c) => (
                <SelectItem key={c.value} value={c.value} variant="menu">
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {choice === "amount" ? (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={ids.amount}
              className="text-type-caption-1 font-medium text-heading-02"
            >
              Amount a day, in US dollars
            </label>
            <Input
              id={ids.amount}
              inputMode="decimal"
              autoComplete="off"
              placeholder="50"
              value={amount}
              aria-invalid={error ? true : undefined}
              onChange={(event) => {
                setAmount(event.target.value);
                if (error) setError(null);
              }}
              className="h-8 px-2.5 tabular-nums"
            />
          </div>
        ) : null}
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
          disabled={save.isPending}
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button type="submit" size="compact" disabled={save.isPending}>
          {save.isPending ? (
            <Spinner className="size-3.5" label="Saving" />
          ) : null}
          Save
        </Button>
      </div>
    </form>
  );
}

/**
 * Workspaces while it loads (D99): the totals, the sign-up row and the table's header as
 * themselves, with the figures, the switch and three rows still to come.
 */
export function AdminWorkspacesSkeleton() {
  return (
    <SettingsPage title={TITLE} description={DESCRIPTION} wide>
      <Figures
        label="Across Lander"
        items={[
          "AI spend today",
          "Workspaces",
          "Waiting",
          "Pages this month",
        ].map((label) => ({
          label,
          value: <SkeletonText className="text-type-body-large" width={40} />,
        }))}
      />
      <section aria-hidden className="flex flex-col gap-4">
        <h2 className="text-type-body-small font-medium text-heading-01">
          Sign-ups
        </h2>
        <AdminRow label="Open" hint={SIGNUP_HINT_OPEN}>
          <SkeletonText className="text-type-body-small" width={32} />
        </AdminRow>
      </section>
      <SettingsDivider />
      <div aria-hidden className="flex flex-col gap-4" inert>
        <div className="flex items-center gap-2">
          <SearchField label="Search workspaces" value="" onChange={() => {}} />
          <FilterSelect value="all" onChange={() => {}} inert />
        </div>
        <Table className="min-w-180">
          <WorkspacesHead />
          <TableBody>
            {[120, 96, 140].map((width) => (
              <TableRow key={width} className="h-12">
                <TableCell>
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
                </TableCell>
                {[16, 16, 40, 56, 52].map((w, i) => (
                  <TableCell key={i}>
                    <SkeletonText className="text-type-body-small" width={w} />
                  </TableCell>
                ))}
                <TableCell />
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </SettingsPage>
  );
}
