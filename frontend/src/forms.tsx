import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { X } from "lucide-react";
import {
  api,
  ApiError,
  cents,
  closed,
  local,
  probabilities,
  singular,
  stages,
  statuses,
  useCRM,
  type Editor,
  type Data,
} from "./model";

type Props = Editor & { close: () => void };
function Modal({
  children,
  cancel,
  drawer = false,
}: {
  children: React.ReactNode;
  cancel: () => void;
  drawer?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!,
      trigger = document.activeElement as HTMLElement;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("input,select,textarea")?.focus();
    return () => {
      dialog.close();
      trigger?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      closedby="any"
      className={drawer ? "drawer" : ""}
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      <div>{children}</div>
    </dialog>
  );
}
export function Confirm({ kind, row, close }: Props) {
  const { refresh, notify } = useCRM();
  const navigate = useNavigate(),
    location = useLocation();
  const [info, setInfo] = useState<{
    message: string;
    revision: string;
    blocked?: boolean;
  }>();
  const [error, setError] = useState("");
  const path = kind + "/" + row.id;
  const loadImpact = useCallback(
    () =>
      api(path + "/impact")
        .then(setInfo)
        .catch(() => setError("Could not check linked records.")),
    [path],
  );
  useEffect(() => {
    void loadImpact();
  }, [loadImpact]);
  function reload(message = "") {
    setInfo(undefined);
    setError(message);
    void loadImpact();
  }
  async function remove() {
    if (!info) return;
    try {
      await api(path + "?confirmed=true&revision=" + info.revision, "DELETE");
      close();
      if (location.pathname === "/" + path)
        navigate("/" + kind, { replace: true });
      notify("Deleted");
      await refresh();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) return reload(e.message);
      setError((e as Error).message);
    }
  }
  return (
    <Modal cancel={close}>
      <h2>Delete {row.name || row.kind}?</h2>
      <p>{info?.message || "Checking links…"}</p>
      {error && (
        <p role="alert">
          {error} {!info && <button onClick={() => reload()}>Retry</button>}
        </p>
      )}
      <footer>
        <button onClick={close}>Cancel</button>
        {info && !info.blocked && (
          <button className="danger" onClick={remove}>
            Delete
          </button>
        )}
      </footer>
    </Modal>
  );
}
type Form = Record<string, string>;
type Options = (string | [number, string])[];
type Field = (
  key: string,
  label: string,
  type?: string,
  options?: Options,
  required?: boolean,
  disabled?: boolean,
) => React.ReactNode;

function initialForm(
  kind: Editor["kind"],
  row: Editor["row"],
  today: string,
): Form {
  const values = Object.fromEntries(
    Object.entries(row).map(([k, v]) => [k, String(v ?? "")]),
  );
  if (kind === "activities")
    return {
      ...values,
      kind: values.kind || "Note",
      occurred: local(row.occurred ? new Date(row.occurred) : new Date()),
    };
  if (kind === "contacts") values.status ||= "Lead";
  if (kind === "deals") {
    values.stage ||= "New";
    values.probability ||= String(probabilities[stages.indexOf(values.stage)]);
    values.value = row.value == null ? "" : (row.value / 100).toFixed(2);
    if (closed(values.stage)) values.actual ||= today;
  }
  return values;
}

function validateForm(kind: Editor["kind"], form: Form) {
  if (kind !== "activities" && !form.name?.trim())
    return new ApiError("Required", 422, "name");
  if (kind === "activities" && !form.description?.trim())
    return new ApiError("Required", 422, "description");
  if (kind === "activities" && !form.occurred)
    return new ApiError("Enter date and time", 422, "occurred");
  if (kind === "deals" && !form.organization_id)
    return new ApiError("Choose an organization", 422, "organization_id");
  if (
    kind === "deals" &&
    (!form.probability.trim() ||
      !(Number(form.probability) >= 0 && Number(form.probability) <= 100))
  )
    return new ApiError("Enter a percentage from 0 to 100", 422, "probability");
}

function reassignmentOrDuplicateWarning(
  kind: Editor["kind"],
  row: Editor["row"],
  form: Form,
  data: Data,
) {
  if (kind === "organizations" || kind === "contacts") {
    const k = kind === "organizations" ? "name" : "email";
    const v = form[k]?.trim().toLowerCase();
    const warnings = [];
    if (
      v &&
      data[kind].some(
        (r) => r.id !== row.id && String(r[k]).toLowerCase() === v,
      )
    )
      warnings.push("Another record has this " + k + ".");
    if (
      kind === "contacts" &&
      row.id &&
      Number(form.organization_id) !== row.organization_id
    ) {
      const affected = data.deals.filter((r) => r.contact_id === row.id).length;
      if (affected)
        warnings.push("Remove this main contact from " + affected + " deals?");
    }
    if (warnings.length) return new ApiError(warnings.join(" "), 409);
  }
  if (
    kind === "deals" &&
    row.contact_id &&
    Number(form.organization_id) !== row.organization_id
  )
    return new ApiError(
      "Remove the previous main contact from this deal?",
      409,
    );
}

function requestBody(kind: Editor["kind"], row: Editor["row"], form: Form) {
  const body: Record<string, string | number> = { ...form };
  if (kind === "deals") {
    const value = cents(form.value);
    if (value === null)
      return new ApiError(
        "Enter a nonnegative USD amount with up to two decimals.",
        422,
        "value",
      );
    body.value = value;
  }
  if (kind === "activities" && form.occurred)
    body.occurred =
      row.occurred && local(new Date(row.occurred)) === form.occurred
        ? row.occurred
        : new Date(form.occurred).toISOString();
  return body;
}

function DealFields({
  data,
  row,
  form,
  field,
}: {
  data: Data;
  row: Editor["row"];
  form: Form;
  field: Field;
}) {
  return (
    <>
      {field(
        "contact_id",
        "Main contact",
        "",
        data.contacts
          .filter((r) => r.organization_id === Number(form.organization_id))
          .map((r) => [r.id, r.name]),
      )}
      {field("value", "Value (USD)", "text", undefined, true)}
      {field("stage", "Stage", "", stages, true)}
      {field(
        "probability",
        "Probability (%)",
        "text",
        undefined,
        true,
        !row.id || row.stage !== form.stage,
      )}
      {field("expected", "Expected close date", "date")}
      {closed(form.stage) && field("actual", "Actual close date", "date")}
    </>
  );
}

export function Drawer({ kind, row, close }: Props) {
  const { data, refresh, notify } = useCRM();
  const [dirty, setDirty] = useState(false),
    [discard, setDiscard] = useState(false),
    [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError>();
  const [form, setForm] = useState(() =>
    initialForm(kind, row, data.dashboard.today),
  );
  function cancel() {
    if (busy) return;
    if (dirty) setDiscard(true);
    else close();
  }
  function change(k: string, v: string) {
    setDirty(true);
    setError(undefined);
    const next = { ...form, [k]: v };
    if (k === "organization_id" && kind === "deals") {
      next.contact_id =
        Number(v) === row.organization_id ? String(row.contact_id ?? "") : "";
    }
    if (k === "stage") {
      next.probability =
        row.id && v === row.stage
          ? String(row.probability)
          : String(probabilities[stages.indexOf(v)]);
      next.actual = closed(v)
        ? row.id && v === row.stage
          ? row.actual!
          : data.dashboard.today
        : "";
    }
    setForm(next);
  }
  async function save(confirmed = false) {
    if (busy) return;
    const invalid = validateForm(kind, form);
    if (invalid) return setError(invalid);
    if (!confirmed) {
      const warning = reassignmentOrDuplicateWarning(kind, row, form, data);
      if (warning) return setError(warning);
    }
    const body = requestBody(kind, row, form);
    if (body instanceof ApiError) return setError(body);
    setBusy(true);
    try {
      await api(
        kind +
          (row.id ? "/" + row.id : "") +
          (confirmed ? "?confirmed=true" : ""),
        row.id ? "PATCH" : "POST",
        body,
      );
      close();
      notify("Saved");
      await refresh();
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e
          : new ApiError("Connection failed. Try saving again.", 0),
      );
    } finally {
      setBusy(false);
    }
  }
  function field(
    k: string,
    label: string,
    type = "text",
    options?: Options,
    required = false,
    disabled = false,
  ) {
    const props = {
      value: form[k] ?? "",
      disabled,
      onChange: (
        e: React.ChangeEvent<
          HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
        >,
      ) => change(k, e.target.value),
    };
    return (
      <label>
        {label}
        {required ? " *" : ""}
        {options ? (
          <select {...props}>
            {(!required || !form[k]) && <option value="">None</option>}
            {options.map((o) =>
              typeof o === "string" ? (
                <option key={o}>{o}</option>
              ) : (
                <option key={o[0]} value={o[0]}>
                  {o[1]}
                </option>
              ),
            )}
          </select>
        ) : type === "area" ? (
          <textarea {...props} />
        ) : (
          <input
            {...props}
            type={type}
            list={k === "industry" ? "industries" : undefined}
          />
        )}
        {error?.field === k && <span role="alert">{error.message}</span>}
      </label>
    );
  }
  return (
    <Modal drawer cancel={cancel}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="row">
          <h2>
            {row.id ? "Edit" : kind === "activities" ? "Log" : "Add"}{" "}
            {singular[kind]}
          </h2>
          <button aria-label="Close" type="button" onClick={cancel}>
            <X />
          </button>
        </div>
        {kind !== "activities" &&
          field("name", "Name", "text", undefined, true)}
        {kind === "organizations" && (
          <>
            {field("industry", "Industry")}
            <datalist id="industries">
              {[...new Set(data.organizations.map((r) => r.industry))].map(
                (i) => (
                  <option key={i}>{i}</option>
                ),
              )}
            </datalist>
            {field("website", "Website")}
            {field("notes", "Notes", "area")}
          </>
        )}
        {(kind === "contacts" || kind === "deals") &&
          field(
            "organization_id",
            "Organization",
            "",
            data.organizations.map((r) => [r.id, r.name]),
            kind === "deals",
          )}
        {kind === "contacts" && (
          <>
            {field("status", "Status", "", statuses, true)}
            {field("job_title", "Job title")}
            {field("email", "Email")}
            {field("phone", "Phone")}
          </>
        )}
        {kind === "deals" && (
          <DealFields data={data} row={row} form={form} field={field} />
        )}
        {kind === "activities" && (
          <>
            {field("kind", "Type", "", ["Note", "Call", "Email"], true)}
            {field("description", "Description", "area", undefined, true)}
            {field("occurred", "Occurred", "datetime-local", undefined, true)}
            {field("due", "Follow-up", "date")}
          </>
        )}
        {error && !error.field && <p role="alert">{error.message}</p>}
        <footer>
          <button type="button" onClick={cancel}>
            Cancel
          </button>
          {error?.status === 409 ? (
            <button
              key="confirm"
              type="button"
              className="primary"
              onClick={() => save(true)}
            >
              Save anyway
            </button>
          ) : (
            <button key="save" className="primary" disabled={busy}>
              Save
            </button>
          )}
        </footer>
      </form>
      {discard && (
        <Modal cancel={() => setDiscard(false)}>
          <h2>Discard unsaved changes?</h2>
          <footer>
            <button onClick={() => setDiscard(false)}>Keep editing</button>
            <button className="danger" onClick={close}>
              Discard changes
            </button>
          </footer>
        </Modal>
      )}
    </Modal>
  );
}
