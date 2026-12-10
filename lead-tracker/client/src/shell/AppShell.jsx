import "./shell.css";

const ROLE_LABEL = {
  owner: "Owner",
  viewer: "Project manager",
  office: "Office",
};

export const PAGE_TITLES = {
  dashboard: "Home",
  board: "Leads",
  schedule: "Schedule",
  more: "More",
  warranty: "Warranty",
  appointments: "Appointments",
  calendar: "Job calendar",
  archive: "Activity",
  goals: "Goals",
  metrics: "Metrics",
  contacts: "Contacts",
  team: "Team",
};

const PRIMARY = [
  { id: "dashboard", label: "Home" },
  { id: "board", label: "Leads" },
  { id: "schedule", label: "Schedule" },
];

export function moreItemsFor(role) {
  const account = { id: "account", label: "Account", hint: "This phone's passcode and sign out", action: "account" };
  if (role === "viewer") {
    return [
      { id: "warranty", label: "Warranty", hint: "Repair requests" },
      { id: "appointments", label: "Appointments", hint: "Upcoming sales visits" },
      { id: "calendar", label: "Job calendar", hint: "Won jobs across the month" },
      { id: "archive", label: "Activity", hint: "Paid jobs and what moved" },
      account,
    ];
  }
  if (role === "office") {
    return [
      { id: "appointments", label: "Appointments", hint: "Upcoming sales visits" },
      { id: "warranty", label: "Warranty", hint: "Repair requests, view only" },
      { id: "calendar", label: "Job calendar", hint: "When jobs are planned" },
      { id: "archive", label: "Activity", hint: "Paid jobs and what moved" },
      account,
    ];
  }
  return [
    { id: "warranty", label: "Warranty", hint: "Repair requests" },
    { id: "appointments", label: "Appointments", hint: "Upcoming sales visits" },
    { id: "calendar", label: "Job calendar", hint: "Won jobs across the month" },
    { id: "archive", label: "Activity", hint: "Paid jobs and what moved" },
    { id: "goals", label: "Goals", hint: "Monthly take-home target" },
    { id: "metrics", label: "Metrics", hint: "Close rate and job pace" },
    { id: "contacts", label: "Contacts", hint: "Customers on file" },
    { id: "team", label: "Team", hint: "Add someone and choose what they see" },
    { id: "payroll", label: "Payroll", hint: "Hours, rates, and pay weeks", action: "payroll" },
    { id: "settings", label: "Settings", hint: "Backups, suppliers, and popups", action: "settings" },
    account,
  ];
}

function Icon({ name }) {
  const common = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" };
  if (name === "home") {
    return (
      <svg {...common}>
        <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z" />
      </svg>
    );
  }
  if (name === "leads") {
    return (
      <svg {...common}>
        <path d="M8 6h12M8 12h12M8 18h12" />
        <path d="M4 6h.01M4 12h.01M4 18h.01" />
      </svg>
    );
  }
  if (name === "schedule") {
    return (
      <svg {...common}>
        <rect x="4" y="5" width="16" height="15" rx="2" />
        <path d="M8 3v4M16 3v4M4 10h16" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="6" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="18" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

const TAB_ICON = { dashboard: "home", board: "leads", schedule: "schedule", more: "more" };

export function AppShell({ role, view, onNavigate, onNewLead, alerts, onOpenAccount, onOpenSettings, onOpenPayroll, children }) {
  const moreItems = moreItemsFor(role);
  const moreIds = new Set(moreItems.map((item) => item.id));
  const moreActive = view === "more" || moreIds.has(view);

  const openItem = (item) => {
    if (item.action === "account") onOpenAccount();
    else if (item.action === "settings") onOpenSettings();
    else if (item.action === "payroll") onOpenPayroll();
    else onNavigate(item.id);
  };

  return (
    <div className="lh-shell">
      <aside className="lh-rail">
        <div className="lh-rail-brand">
          <img className="lh-mark" src="/logo-mark.png" alt="" />
          <div>
            <div className="lh-brand">Lead Hammer</div>
            <div className="lh-page">{ROLE_LABEL[role] || "Signed in"}</div>
          </div>
        </div>
        {PRIMARY.map((item) => (
          <button key={item.id} type="button" className={view === item.id ? "on" : ""} onClick={() => onNavigate(item.id)}>
            {item.label}
          </button>
        ))}
        <div className="lh-rail-label">More</div>
        {moreItems.map((item) => (
          <button key={item.id} type="button" className={view === item.id ? "on" : ""} onClick={() => openItem(item)}>
            {item.label}
          </button>
        ))}
      </aside>
      <div className="lh-main">
        <header className="lh-top">
          <img className="lh-mark" src="/logo-mark.png" alt="" />
          <div>
            <div className="lh-brand">Lead Hammer</div>
            <div className="lh-page">{PAGE_TITLES[view] || "Lead Hammer"}</div>
          </div>
          <div className="lh-top-actions">
            {alerts}
            {onNewLead && (
              <button type="button" className="lh-new" onClick={onNewLead}>
                + New lead
              </button>
            )}
          </div>
        </header>
        <div className="lh-content">{children}</div>
        <nav className="lh-tabbar" aria-label="Main">
          {PRIMARY.map((item) => (
            <button key={item.id} type="button" className={view === item.id ? "lh-tab on" : "lh-tab"} onClick={() => onNavigate(item.id)}>
              <Icon name={TAB_ICON[item.id]} />
              {item.label}
            </button>
          ))}
          <button type="button" className={moreActive ? "lh-tab on" : "lh-tab"} onClick={() => onNavigate("more")}>
            <Icon name="more" />
            More
          </button>
        </nav>
      </div>
    </div>
  );
}

export function MoreMenu({ role, onNavigate, onOpenAccount, onOpenSettings, onOpenPayroll, openWarrantyCount }) {
  const items = moreItemsFor(role);
  return (
    <div className="lh-more">
      <div className="lh-more-intro">
        {role === "owner" && "Everything that isn't the day-to-day board lives here."}
        {role === "viewer" && "Jobs, warranty, and the calendar. Pay and settings stay with the owner."}
        {role === "office" && "Look up a customer, an appointment, or what's on the calendar. Pay and the schedule controls stay with the owner."}
      </div>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className="lh-more-item"
          onClick={() => {
            if (item.action === "account") onOpenAccount();
            else if (item.action === "settings") onOpenSettings();
            else if (item.action === "payroll") onOpenPayroll();
            else onNavigate(item.id);
          }}
        >
          <strong>
            {item.label}
            {item.id === "warranty" && openWarrantyCount > 0 ? ` (${openWarrantyCount})` : ""}
          </strong>
          <span>{item.hint}</span>
        </button>
      ))}
    </div>
  );
}
