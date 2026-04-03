const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const path = require("path");

const port = process.env.PORT || 3000;
const root = __dirname;
const dataFile = path.join(root, "data", "db.json");
const sessions = new Map();

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const roleLabels = {
  admin: "Administrator",
  teacher: "Teacher",
  parent: "Parent",
  student: "Student",
  system: "System",
};

const statusLabels = {
  pending: "Pending",
  reviewed: "Reviewed",
  approved: "Approved",
  unpaid: "Unpaid",
  "partly-paid": "Partly paid",
  paid: "Paid",
};

function readDb() {
  return JSON.parse(fs.readFileSync(dataFile, "utf8"));
}

function writeDb(data) {
  fs.writeFileSync(dataFile, `${JSON.stringify(data, null, 2)}\n`);
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(payload));
}

function sendFile(filePath, response) {
  fs.readFile(filePath, (error, data) => {
    if (error) {
      sendJson(response, 500, { error: "Unable to read file." });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    response.writeHead(200, {
      "Content-Type": mimeTypes[ext] || "application/octet-stream",
    });
    response.end(data);
  });
}

function parseBody(request) {
  return new Promise((resolve, reject) => {
    let raw = "";

    request.on("data", (chunk) => {
      raw += chunk;

      if (raw.length > 1_000_000) {
        reject(new Error("Request body is too large."));
        request.destroy();
      }
    });

    request.on("end", () => {
      if (!raw) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(new Error("Invalid JSON body."));
      }
    });

    request.on("error", reject);
  });
}

function createId(prefix) {
  return `${prefix}-${crypto.randomBytes(4).toString("hex")}`;
}

function audienceToRoles(audience) {
  if (audience === "staff") {
    return ["admin", "teacher"];
  }

  if (audience === "all") {
    return ["admin", "teacher", "parent", "student"];
  }

  return [audience];
}

function audienceLabel(audience) {
  if (audience === "all") {
    return "Whole school";
  }

  if (audience === "staff") {
    return "Staff only";
  }

  return roleLabels[audience] ? `${roleLabels[audience]}s` : audience;
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    roleLabel: roleLabels[user.role],
  };
}

function getSessionToken(request) {
  return request.headers["x-session-token"];
}

function getSessionUser(request, db) {
  const token = getSessionToken(request);

  if (!token || !sessions.has(token)) {
    return null;
  }

  const session = sessions.get(token);
  return db.users.find((user) => user.id === session.userId) || null;
}

function createSession(userId) {
  const token = crypto.randomBytes(24).toString("hex");
  sessions.set(token, { userId, createdAt: Date.now() });
  return token;
}

function clearSession(request) {
  const token = getSessionToken(request);
  if (token) {
    sessions.delete(token);
  }
}

function requireUser(request, response, db) {
  const user = getSessionUser(request, db);

  if (!user) {
    sendJson(response, 401, { error: "Please sign in first." });
    return null;
  }

  return user;
}

function sum(values) {
  return values.reduce((total, value) => total + value, 0);
}

function feeBalance(fee) {
  return Math.max(0, Number(fee.amountDue) - Number(fee.amountPaid));
}

function enrichFees(fees, db) {
  return fees
    .map((fee) => {
      const student = db.students.find((item) => item.id === fee.studentId);
      return {
        ...fee,
        studentName: student ? student.name : "Unknown student",
        balance: feeBalance(fee),
        statusLabel: statusLabels[fee.status] || fee.status,
      };
    })
    .sort((left, right) => new Date(left.dueDate) - new Date(right.dueDate));
}

function relevantAnnouncements(user, db) {
  return db.announcements
    .filter((item) => audienceToRoles(item.audience).includes(user.role))
    .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt))
    .slice(0, 6)
    .map((item) => ({
      ...item,
      audienceLabel: audienceLabel(item.audience),
    }));
}

function relevantMessages(user, db) {
  return db.messages
    .filter((item) => user.role === "admin" || item.targetRoles.includes(user.role) || item.senderId === user.id)
    .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt))
    .slice(0, 7)
    .map((item) => ({
      ...item,
      audienceLabel: audienceLabel(item.audience),
      senderRoleLabel: roleLabels[item.senderRole] || item.senderRole,
    }));
}

function relevantAdmissions(user, db) {
  if (user.role !== "admin") {
    return [];
  }

  return db.admissions
    .slice()
    .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt))
    .map((item) => ({
      ...item,
      statusLabel: statusLabels[item.status] || item.status,
    }));
}

function relevantFees(user, db) {
  if (user.role === "admin") {
    return enrichFees(db.fees, db);
  }

  if (user.role === "parent") {
    return enrichFees(
      db.fees.filter((fee) => user.linkedStudentIds.includes(fee.studentId)),
      db
    );
  }

  if (user.role === "student") {
    return enrichFees(
      db.fees.filter((fee) => fee.studentId === user.studentId),
      db
    );
  }

  return [];
}

function messageAudiencesForRole(role) {
  if (role === "admin") {
    return ["all", "staff", "parent", "student"];
  }

  if (role === "teacher") {
    return ["admin", "parent", "student"];
  }

  if (role === "parent") {
    return ["admin", "teacher"];
  }

  if (role === "student") {
    return ["admin", "teacher"];
  }

  return ["admin"];
}

function announcementAudiencesForRole(role) {
  if (role === "admin") {
    return ["all", "staff", "parent", "student"];
  }

  if (role === "teacher") {
    return ["student", "parent"];
  }

  return [];
}

function buildStats(user, db) {
  if (user.role === "admin") {
    const unpaidFees = db.fees.filter((fee) => fee.status !== "paid");
    const totalCollected = sum(db.fees.map((fee) => Number(fee.amountPaid)));

    return [
      {
        value: String(db.students.length),
        label: "Students on file",
        note: "Live student records in demo data",
      },
      {
        value: String(db.admissions.filter((item) => item.status === "pending").length),
        label: "Pending admissions",
        note: "Applications waiting for action",
      },
      {
        value: String(unpaidFees.length),
        label: "Open invoices",
        note: "Records still carrying balances",
      },
      {
        value: `NGN ${Math.round(totalCollected / 1000)}k`,
        label: "Fees recorded",
        note: "Total payments logged in this demo",
      },
    ];
  }

  if (user.role === "teacher") {
    return [
      {
        value: String(user.dashboard.classesToday),
        label: "Classes today",
        note: "Scheduled teaching periods",
      },
      {
        value: String(user.dashboard.assignmentQueue),
        label: "Assignments pending",
        note: "Work needing review",
      },
      {
        value: String(relevantMessages(user, db).length),
        label: "Recent messages",
        note: "Role-visible communication items",
      },
      {
        value: String(relevantAnnouncements(user, db).length),
        label: "Live notices",
        note: "Announcements visible to teachers",
      },
    ];
  }

  if (user.role === "parent") {
    const fees = relevantFees(user, db);
    return [
      {
        value: String(user.linkedStudentIds.length),
        label: "Linked children",
        note: "Students connected to this account",
      },
      {
        value: `NGN ${Math.round(sum(fees.map((fee) => fee.balance)) / 1000)}k`,
        label: "Outstanding balance",
        note: "Open invoices across linked students",
      },
      {
        value: String(relevantAnnouncements(user, db).length),
        label: "School notices",
        note: "Announcements visible to parents",
      },
      {
        value: String(relevantMessages(user, db).length),
        label: "Recent messages",
        note: "Communication involving parents",
      },
    ];
  }

  const student = db.students.find((item) => item.id === user.studentId);
  return [
    {
      value: `${student ? student.average : 0}%`,
      label: "Current average",
      note: "Seeded academic snapshot",
    },
    {
      value: String(user.dashboard.assignmentQueue),
      label: "Assignments due",
      note: "Tasks listed for the student role",
    },
    {
      value: `${student ? student.attendance : 0}%`,
      label: "Attendance",
      note: "Current term attendance figure",
    },
    {
      value: String(relevantAnnouncements(user, db).length),
      label: "Notice board",
      note: "Visible school-wide updates",
    },
  ];
}

function buildDashboard(user, db) {
  return {
    school: db.school,
    user: publicUser(user),
    stats: buildStats(user, db),
    tasks: user.dashboard.tasks,
    spotlight: {
      title: user.dashboard.spotlightTitle,
      description: user.dashboard.spotlightDescription,
      items: user.dashboard.spotlightItems,
    },
    announcements: relevantAnnouncements(user, db),
    messages: relevantMessages(user, db),
    admissions: relevantAdmissions(user, db),
    fees: relevantFees(user, db),
    permissions: {
      canPostAnnouncement: ["admin", "teacher"].includes(user.role),
      canReviewAdmissions: user.role === "admin",
      canRecordPayment: ["admin", "parent"].includes(user.role),
      messageAudiences: messageAudiencesForRole(user.role),
      announcementAudiences: announcementAudiencesForRole(user.role),
    },
  };
}

function validateText(value, label, maxLength) {
  const text = String(value || "").trim();

  if (!text) {
    throw new Error(`${label} is required.`);
  }

  if (text.length > maxLength) {
    throw new Error(`${label} is too long.`);
  }

  return text;
}

async function handleApi(request, response, requestUrl) {
  const db = readDb();

  if (request.method === "GET" && requestUrl.pathname === "/api/public") {
    sendJson(response, 200, {
      school: db.school,
      demoLogins: db.users.map((user) => ({
        email: user.email,
        password: user.password,
        role: user.role,
        roleLabel: roleLabels[user.role],
      })),
      publicAnnouncements: db.announcements
        .filter((item) => item.audience === "all")
        .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt))
        .slice(0, 3),
    });
    return;
  }

  if (request.method === "POST" && requestUrl.pathname === "/api/login") {
    const body = await parseBody(request);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "").trim();
    const user = db.users.find((item) => item.email.toLowerCase() === email && item.password === password);

    if (!user) {
      sendJson(response, 401, { error: "Invalid email or password." });
      return;
    }

    const token = createSession(user.id);
    sendJson(response, 200, {
      token,
      dashboard: buildDashboard(user, db),
    });
    return;
  }

  if (request.method === "POST" && requestUrl.pathname === "/api/logout") {
    clearSession(request);
    sendJson(response, 200, { ok: true });
    return;
  }

  if (request.method === "GET" && requestUrl.pathname === "/api/dashboard") {
    const user = requireUser(request, response, db);
    if (!user) {
      return;
    }

    sendJson(response, 200, buildDashboard(user, db));
    return;
  }

  if (request.method === "POST" && requestUrl.pathname === "/api/messages") {
    const user = requireUser(request, response, db);
    if (!user) {
      return;
    }

    const body = await parseBody(request);
    const text = validateText(body.text, "Message", 180);
    const audience = String(body.audience || "");

    if (!messageAudiencesForRole(user.role).includes(audience)) {
      sendJson(response, 400, { error: "This audience is not allowed for your role." });
      return;
    }

    db.messages.push({
      id: createId("msg"),
      senderId: user.id,
      senderName: user.name,
      senderRole: user.role,
      audience,
      targetRoles: audienceToRoles(audience),
      text,
      createdAt: new Date().toISOString(),
    });

    writeDb(db);
    sendJson(response, 201, { ok: true });
    return;
  }

  if (request.method === "POST" && requestUrl.pathname === "/api/announcements") {
    const user = requireUser(request, response, db);
    if (!user) {
      return;
    }

    if (!["admin", "teacher"].includes(user.role)) {
      sendJson(response, 403, { error: "You cannot post announcements." });
      return;
    }

    const body = await parseBody(request);
    const title = validateText(body.title, "Title", 70);
    const messageBody = validateText(body.body, "Body", 220);
    const audience = String(body.audience || "");

    if (!announcementAudiencesForRole(user.role).includes(audience)) {
      sendJson(response, 400, { error: "Invalid announcement audience." });
      return;
    }

    db.announcements.unshift({
      id: createId("ann"),
      title,
      body: messageBody,
      audience,
      authorId: user.id,
      authorName: user.name,
      createdAt: new Date().toISOString(),
    });

    writeDb(db);
    sendJson(response, 201, { ok: true });
    return;
  }

  if (request.method === "POST" && requestUrl.pathname === "/api/admissions") {
    const body = await parseBody(request);
    const guardianName = validateText(body.guardianName, "Guardian name", 70);
    const studentName = validateText(body.studentName, "Student name", 70);
    const email = validateText(body.email, "Email", 90);
    const classLevel = validateText(body.classLevel, "Class level", 40);
    const notes = String(body.notes || "").trim().slice(0, 240);
    const timestamp = new Date().toISOString();

    db.admissions.unshift({
      id: createId("adm"),
      guardianName,
      studentName,
      email,
      classLevel,
      notes,
      status: "pending",
      createdAt: timestamp,
    });

    db.messages.unshift({
      id: createId("msg"),
      senderId: "system",
      senderName: "Admissions Desk",
      senderRole: "system",
      audience: "admin",
      targetRoles: ["admin"],
      text: `New admission request from ${guardianName} for ${studentName} (${classLevel}).`,
      createdAt: timestamp,
    });

    writeDb(db);
    sendJson(response, 201, { ok: true });
    return;
  }

  if (request.method === "POST" && requestUrl.pathname === "/api/admissions/review") {
    const user = requireUser(request, response, db);
    if (!user) {
      return;
    }

    if (user.role !== "admin") {
      sendJson(response, 403, { error: "Only administrators can review admissions." });
      return;
    }

    const body = await parseBody(request);
    const status = String(body.status || "");
    const admissionId = String(body.admissionId || "");

    if (!["reviewed", "approved"].includes(status)) {
      sendJson(response, 400, { error: "Invalid admission status." });
      return;
    }

    const record = db.admissions.find((item) => item.id === admissionId);

    if (!record) {
      sendJson(response, 404, { error: "Admission record not found." });
      return;
    }

    record.status = status;
    writeDb(db);
    sendJson(response, 200, { ok: true });
    return;
  }

  if (request.method === "POST" && requestUrl.pathname === "/api/fees/pay") {
    const user = requireUser(request, response, db);
    if (!user) {
      return;
    }

    if (!["admin", "parent"].includes(user.role)) {
      sendJson(response, 403, { error: "This role cannot record payments." });
      return;
    }

    const body = await parseBody(request);
    const feeId = String(body.feeId || "");
    const amount = Number(body.amount || 0);

    if (!feeId || !Number.isFinite(amount) || amount <= 0) {
      sendJson(response, 400, { error: "A valid invoice and amount are required." });
      return;
    }

    const fee = db.fees.find((item) => item.id === feeId);

    if (!fee) {
      sendJson(response, 404, { error: "Invoice not found." });
      return;
    }

    if (user.role === "parent" && !user.linkedStudentIds.includes(fee.studentId)) {
      sendJson(response, 403, { error: "You can only pay for linked students." });
      return;
    }

    fee.amountPaid = Math.min(Number(fee.amountDue), Number(fee.amountPaid) + amount);
    fee.status = fee.amountPaid >= Number(fee.amountDue)
      ? "paid"
      : fee.amountPaid > 0
        ? "partly-paid"
        : "unpaid";

    db.messages.unshift({
      id: createId("msg"),
      senderId: "system",
      senderName: "Finance Desk",
      senderRole: "system",
      audience: "admin",
      targetRoles: ["admin"],
      text: `${user.name} recorded a payment of NGN ${amount.toLocaleString("en-NG")} for invoice ${fee.id}.`,
      createdAt: new Date().toISOString(),
    });

    writeDb(db);
    sendJson(response, 200, { ok: true });
    return;
  }

  sendJson(response, 404, { error: "API route not found." });
}

const server = http.createServer(async (request, response) => {
  const requestUrl = new URL(request.url, `http://${request.headers.host}`);

  try {
    if (requestUrl.pathname.startsWith("/api/")) {
      await handleApi(request, response, requestUrl);
      return;
    }

    const cleanPath = requestUrl.pathname === "/" ? "/index.html" : requestUrl.pathname;
    const safePath = path.normalize(cleanPath).replace(/^(\.\.[/\\])+/, "");
    const filePath = path.join(root, safePath);

    fs.stat(filePath, (error, stats) => {
      if (!error && stats.isFile()) {
        sendFile(filePath, response);
        return;
      }

      sendFile(path.join(root, "index.html"), response);
    });
  } catch (error) {
    sendJson(response, 500, { error: error.message || "Server error." });
  }
});

server.listen(port, () => {
  console.log(`SchoolSphere is running at http://localhost:${port}`);
});
