const state = {
  token: window.localStorage.getItem("schoolsphere-session-token") || "",
  dashboard: null,
  publicData: null,
};

const audienceLabels = {
  all: "Whole school",
  admin: "Administrators",
  teacher: "Teachers",
  parent: "Parents",
  student: "Students",
  staff: "Staff only",
};

const refs = {
  schoolName: document.getElementById("school-name"),
  schoolMeta: document.getElementById("school-meta"),
  demoUsers: document.getElementById("demo-users"),
  loginForm: document.getElementById("login-form"),
  loginEmail: document.getElementById("login-email"),
  loginPassword: document.getElementById("login-password"),
  logoutButton: document.getElementById("logout-button"),
  authFeedback: document.getElementById("auth-feedback"),
  sessionUser: document.getElementById("session-user"),
  sessionRole: document.getElementById("session-role"),
  workspaceEmpty: document.getElementById("workspace-empty"),
  workspaceContent: document.getElementById("workspace-content"),
  dashboardRole: document.getElementById("dashboard-role"),
  dashboardTitle: document.getElementById("dashboard-title"),
  dashboardSubtitle: document.getElementById("dashboard-subtitle"),
  termPill: document.getElementById("term-pill"),
  statsGrid: document.getElementById("stats-grid"),
  announcementsList: document.getElementById("announcements-list"),
  announcementForm: document.getElementById("announcement-form"),
  announcementAudience: document.getElementById("announcement-audience"),
  announcementTitle: document.getElementById("announcement-title"),
  announcementBody: document.getElementById("announcement-body"),
  announcementScope: document.getElementById("announcement-scope"),
  messagesList: document.getElementById("messages-list"),
  messageForm: document.getElementById("message-form"),
  messageAudience: document.getElementById("message-audience"),
  messageBody: document.getElementById("message-body"),
  spotlightTitle: document.getElementById("spotlight-title"),
  spotlightDescription: document.getElementById("spotlight-description"),
  tasksList: document.getElementById("tasks-list"),
  spotlightList: document.getElementById("spotlight-list"),
  admissionsList: document.getElementById("admissions-list"),
  admissionsBadge: document.getElementById("admissions-badge"),
  feesList: document.getElementById("fees-list"),
  feesBadge: document.getElementById("fees-badge"),
  paymentForm: document.getElementById("payment-form"),
  paymentFeeId: document.getElementById("payment-fee-id"),
  paymentAmount: document.getElementById("payment-amount"),
  workspaceFeedback: document.getElementById("workspace-feedback"),
  admissionForm: document.getElementById("admission-form"),
  admissionFeedback: document.getElementById("admission-feedback"),
  publicAnnouncements: document.getElementById("public-announcements"),
  refreshButton: document.getElementById("refresh-button"),
  menuToggle: document.querySelector(".menu-toggle"),
  nav: document.querySelector(".nav"),
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatDate(value) {
  if (!value) {
    return "";
  }

  const date = new Date(value);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatCurrency(value) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

function setFeedback(element, message, tone = "") {
  element.textContent = message || "";
  element.classList.remove("is-error", "is-success");

  if (tone) {
    element.classList.add(`is-${tone}`);
  }
}

async function api(path, options = {}) {
  const request = {
    method: options.method || "GET",
    headers: {
      Accept: "application/json",
      ...(options.headers || {}),
    },
  };

  if (state.token) {
    request.headers["x-session-token"] = state.token;
  }

  if (options.body !== undefined) {
    request.headers["Content-Type"] = "application/json";
    request.body = JSON.stringify(options.body);
  }

  const response = await fetch(path, request);
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.error || "Request failed");
  }

  return payload;
}

function renderDemoUsers() {
  const users = state.publicData?.demoLogins || [];

  refs.demoUsers.innerHTML = users
    .map(
      (user) => `
        <article class="demo-user">
          <div>
            <strong>${escapeHtml(user.roleLabel)}</strong>
            <span>${escapeHtml(user.email)} | ${escapeHtml(user.password)}</span>
          </div>
          <button
            class="demo-fill"
            type="button"
            data-email="${escapeHtml(user.email)}"
            data-password="${escapeHtml(user.password)}"
          >
            Use
          </button>
        </article>
      `
    )
    .join("");

  refs.demoUsers.querySelectorAll(".demo-fill").forEach((button) => {
    button.addEventListener("click", () => {
      refs.loginEmail.value = button.dataset.email || "";
      refs.loginPassword.value = button.dataset.password || "";
      setFeedback(refs.authFeedback, "Credentials copied into the form.", "success");
    });
  });
}

function renderPublicAnnouncements() {
  const announcements = state.publicData?.publicAnnouncements || [];

  refs.publicAnnouncements.innerHTML = announcements
    .map(
      (item) => `
        <article class="public-notice">
          <strong>${escapeHtml(item.title)}</strong>
          <span>${escapeHtml(item.body)}</span>
        </article>
      `
    )
    .join("");
}

function renderStats(items) {
  refs.statsGrid.innerHTML = items
    .map(
      (item) => `
        <article class="stat-card">
          <strong>${escapeHtml(item.value)}</strong>
          <span>${escapeHtml(item.label)}</span>
          <small>${escapeHtml(item.note)}</small>
        </article>
      `
    )
    .join("");
}

function renderList(container, items, emptyText, mapper) {
  if (!items.length) {
    container.innerHTML = `<p class="collection-empty">${escapeHtml(emptyText)}</p>`;
    return;
  }

  container.innerHTML = items.map(mapper).join("");
}

function renderAnnouncements(items) {
  renderList(
    refs.announcementsList,
    items,
    "No announcements are available for this role yet.",
    (item) => `
      <article class="collection-item">
        <header>
          <div>
            <h4>${escapeHtml(item.title)}</h4>
            <p>${escapeHtml(item.body)}</p>
          </div>
          <span class="meta-chip">${escapeHtml(item.audienceLabel)}</span>
        </header>
        <div class="collection-meta">
          <span class="meta-chip">${escapeHtml(item.authorName)}</span>
          <span class="meta-chip">${escapeHtml(formatDate(item.createdAt))}</span>
        </div>
      </article>
    `
  );
}

function renderMessages(items) {
  renderList(
    refs.messagesList,
    items,
    "No messages yet for this dashboard.",
    (item) => `
      <article class="collection-item">
        <header>
          <strong>${escapeHtml(item.senderName)} (${escapeHtml(item.senderRoleLabel)})</strong>
          <span class="meta-chip">${escapeHtml(formatDate(item.createdAt))}</span>
        </header>
        <p>${escapeHtml(item.text)}</p>
        <div class="collection-meta">
          <span class="meta-chip">${escapeHtml(item.audienceLabel)}</span>
        </div>
      </article>
    `
  );
}

function renderAdmissions(items, canReview) {
  renderList(
    refs.admissionsList,
    items,
    canReview
      ? "No admissions are waiting for review."
      : "Admissions are managed by the administration team.",
    (item) => `
      <article class="collection-item">
        <header>
          <strong>${escapeHtml(item.studentName)}</strong>
          <span class="meta-chip">${escapeHtml(item.statusLabel)}</span>
        </header>
        <p>${escapeHtml(item.guardianName)} applied for ${escapeHtml(item.classLevel)}.</p>
        <div class="collection-meta">
          <span class="meta-chip">${escapeHtml(item.email)}</span>
          <span class="meta-chip">${escapeHtml(formatDate(item.createdAt))}</span>
        </div>
        ${canReview ? `
          <div class="collection-actions">
            <button class="small-button" type="button" data-admission-action="reviewed" data-admission-id="${escapeHtml(item.id)}">Mark Reviewed</button>
            <button class="small-button" type="button" data-admission-action="approved" data-admission-id="${escapeHtml(item.id)}">Approve</button>
          </div>
        ` : ""}
      </article>
    `
  );
}

function renderFees(items) {
  renderList(
    refs.feesList,
    items,
    "No fee records are visible for this role.",
    (item) => `
      <article class="collection-item">
        <header>
          <strong>${escapeHtml(item.studentName)}</strong>
          <span class="meta-chip">${escapeHtml(item.statusLabel)}</span>
        </header>
        <p>${escapeHtml(item.description)}</p>
        <div class="collection-meta">
          <span class="meta-chip">Due ${escapeHtml(formatDate(item.dueDate))}</span>
          <span class="meta-chip">Paid ${escapeHtml(formatCurrency(item.amountPaid))}</span>
          <span class="meta-chip">Balance ${escapeHtml(formatCurrency(item.balance))}</span>
        </div>
      </article>
    `
  );
}

function renderSimpleList(container, items, emptyText) {
  if (!items.length) {
    container.innerHTML = `<li>${escapeHtml(emptyText)}</li>`;
    return;
  }

  container.innerHTML = items
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join("");
}

function fillSelect(select, options) {
  select.innerHTML = options
    .map((option) => `<option value="${escapeHtml(option)}">${escapeHtml(audienceLabels[option] || option)}</option>`)
    .join("");
}

function renderSessionBox() {
  const user = state.dashboard?.user;

  if (!user) {
    refs.sessionUser.textContent = "Not signed in";
    refs.sessionRole.textContent = "Use a demo account to open the live workspace.";
    refs.logoutButton.disabled = true;
    refs.workspaceEmpty.classList.remove("is-hidden");
    refs.workspaceContent.classList.add("is-hidden");
    return;
  }

  refs.sessionUser.textContent = user.name;
  refs.sessionRole.textContent = `${user.roleLabel} | ${user.email}`;
  refs.logoutButton.disabled = false;
  refs.workspaceEmpty.classList.add("is-hidden");
  refs.workspaceContent.classList.remove("is-hidden");
}

function renderDashboard() {
  const dashboard = state.dashboard;

  renderSessionBox();

  if (!dashboard) {
    return;
  }

  refs.dashboardRole.textContent = `${dashboard.user.roleLabel} dashboard`;
  refs.dashboardTitle.textContent = `Welcome, ${dashboard.user.name}`;
  refs.dashboardSubtitle.textContent = `${dashboard.school.name} | ${dashboard.school.campus}`;
  refs.termPill.textContent = dashboard.school.term;
  refs.announcementScope.textContent = dashboard.permissions.canPostAnnouncement
    ? "You can post"
    : "Read only";
  refs.admissionsBadge.textContent = dashboard.permissions.canReviewAdmissions
    ? "Admin review"
    : "View only";
  refs.feesBadge.textContent = dashboard.permissions.canRecordPayment
    ? "Payments enabled"
    : "Read only";

  renderStats(dashboard.stats);
  renderAnnouncements(dashboard.announcements);
  renderMessages(dashboard.messages);
  renderAdmissions(dashboard.admissions, dashboard.permissions.canReviewAdmissions);
  renderFees(dashboard.fees);
  renderSimpleList(refs.tasksList, dashboard.tasks, "No role tasks have been assigned yet.");
  renderSimpleList(refs.spotlightList, dashboard.spotlight.items, "No highlights available yet.");

  refs.spotlightTitle.textContent = dashboard.spotlight.title;
  refs.spotlightDescription.textContent = dashboard.spotlight.description;

  refs.announcementForm.classList.toggle("is-hidden", !dashboard.permissions.canPostAnnouncement);
  refs.paymentForm.classList.toggle("is-hidden", !dashboard.permissions.canRecordPayment || !dashboard.fees.length);

  fillSelect(refs.messageAudience, dashboard.permissions.messageAudiences);
  fillSelect(refs.announcementAudience, dashboard.permissions.announcementAudiences);

  refs.paymentFeeId.innerHTML = dashboard.fees
    .map(
      (fee) => `
        <option value="${escapeHtml(fee.id)}">
          ${escapeHtml(`${fee.studentName} | ${fee.description} | ${formatCurrency(fee.balance)}`)}
        </option>
      `
    )
    .join("");
}

async function loadPublicData() {
  state.publicData = await api("/api/public");

  refs.schoolName.textContent = state.publicData.school.name;
  refs.schoolMeta.textContent = `${state.publicData.school.term} | ${state.publicData.school.campus}`;

  renderDemoUsers();
  renderPublicAnnouncements();
}

async function loadDashboard() {
  if (!state.token) {
    state.dashboard = null;
    renderSessionBox();
    return;
  }

  try {
    state.dashboard = await api("/api/dashboard");
    renderDashboard();
  } catch (error) {
    state.token = "";
    state.dashboard = null;
    window.localStorage.removeItem("schoolsphere-session-token");
    renderSessionBox();
    setFeedback(refs.authFeedback, error.message, "error");
  }
}

async function handleLogin(event) {
  event.preventDefault();
  setFeedback(refs.authFeedback, "");

  try {
    const payload = await api("/api/login", {
      method: "POST",
      body: {
        email: refs.loginEmail.value.trim(),
        password: refs.loginPassword.value.trim(),
      },
    });

    state.token = payload.token;
    state.dashboard = payload.dashboard;
    window.localStorage.setItem("schoolsphere-session-token", state.token);

    renderDashboard();
    setFeedback(refs.authFeedback, "Login successful. The dashboard is now live.", "success");
  } catch (error) {
    setFeedback(refs.authFeedback, error.message, "error");
  }
}

async function handleLogout() {
  try {
    if (state.token) {
      await api("/api/logout", { method: "POST" });
    }
  } catch (error) {
    // Ignore logout request errors and clear locally.
  }

  state.token = "";
  state.dashboard = null;
  window.localStorage.removeItem("schoolsphere-session-token");
  renderSessionBox();
  refs.statsGrid.innerHTML = "";
  refs.announcementsList.innerHTML = "";
  refs.messagesList.innerHTML = "";
  refs.admissionsList.innerHTML = "";
  refs.feesList.innerHTML = "";
  setFeedback(refs.authFeedback, "Session closed.", "success");
  setFeedback(refs.workspaceFeedback, "");
}

async function submitAnnouncement(event) {
  event.preventDefault();
  setFeedback(refs.workspaceFeedback, "");

  try {
    await api("/api/announcements", {
      method: "POST",
      body: {
        title: refs.announcementTitle.value.trim(),
        body: refs.announcementBody.value.trim(),
        audience: refs.announcementAudience.value,
      },
    });

    refs.announcementForm.reset();
    await loadDashboard();
    await loadPublicData();
    setFeedback(refs.workspaceFeedback, "Announcement posted successfully.", "success");
  } catch (error) {
    setFeedback(refs.workspaceFeedback, error.message, "error");
  }
}

async function submitMessage(event) {
  event.preventDefault();
  setFeedback(refs.workspaceFeedback, "");

  try {
    await api("/api/messages", {
      method: "POST",
      body: {
        audience: refs.messageAudience.value,
        text: refs.messageBody.value.trim(),
      },
    });

    refs.messageForm.reset();
    await loadDashboard();
    setFeedback(refs.workspaceFeedback, "Message sent to the selected audience.", "success");
  } catch (error) {
    setFeedback(refs.workspaceFeedback, error.message, "error");
  }
}

async function submitAdmission(event) {
  event.preventDefault();
  setFeedback(refs.admissionFeedback, "");

  const formData = new FormData(refs.admissionForm);
  const payload = Object.fromEntries(formData.entries());

  try {
    await api("/api/admissions", {
      method: "POST",
      body: payload,
    });

    refs.admissionForm.reset();
    await loadPublicData();

    if (state.token) {
      await loadDashboard();
    }

    setFeedback(refs.admissionFeedback, "Admission request submitted successfully.", "success");
  } catch (error) {
    setFeedback(refs.admissionFeedback, error.message, "error");
  }
}

async function submitPayment(event) {
  event.preventDefault();
  setFeedback(refs.workspaceFeedback, "");

  try {
    await api("/api/fees/pay", {
      method: "POST",
      body: {
        feeId: refs.paymentFeeId.value,
        amount: Number(refs.paymentAmount.value),
      },
    });

    refs.paymentForm.reset();
    await loadDashboard();
    setFeedback(refs.workspaceFeedback, "Payment recorded in demo data.", "success");
  } catch (error) {
    setFeedback(refs.workspaceFeedback, error.message, "error");
  }
}

async function handleAdmissionActions(event) {
  const button = event.target.closest("[data-admission-id]");
  if (!button) {
    return;
  }

  setFeedback(refs.workspaceFeedback, "");

  try {
    await api("/api/admissions/review", {
      method: "POST",
      body: {
        admissionId: button.dataset.admissionId,
        status: button.dataset.admissionAction,
      },
    });

    await loadDashboard();
    setFeedback(refs.workspaceFeedback, "Admission status updated.", "success");
  } catch (error) {
    setFeedback(refs.workspaceFeedback, error.message, "error");
  }
}

function attachEvents() {
  refs.loginForm.addEventListener("submit", handleLogin);
  refs.logoutButton.addEventListener("click", handleLogout);
  refs.announcementForm.addEventListener("submit", submitAnnouncement);
  refs.messageForm.addEventListener("submit", submitMessage);
  refs.admissionForm.addEventListener("submit", submitAdmission);
  refs.paymentForm.addEventListener("submit", submitPayment);
  refs.admissionsList.addEventListener("click", handleAdmissionActions);
  refs.refreshButton.addEventListener("click", async () => {
    await loadDashboard();
    setFeedback(refs.workspaceFeedback, "Dashboard refreshed.", "success");
  });

  refs.menuToggle?.addEventListener("click", () => {
    const open = refs.nav.classList.toggle("is-open");
    refs.menuToggle.setAttribute("aria-expanded", String(open));
  });
}

async function init() {
  attachEvents();

  try {
    await loadPublicData();
    await loadDashboard();
  } catch (error) {
    setFeedback(refs.authFeedback, error.message, "error");
  }
}

init();
