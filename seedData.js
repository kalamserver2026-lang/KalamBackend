export const DEFAULT_CREDENTIAL = "123456789";

export const INITIAL_MAIN_ADMIN = {
  username: DEFAULT_CREDENTIAL,
  password: DEFAULT_CREDENTIAL,
  passwordUpdatedAt: null,
  lastLoginAt: null
};

export const INITIAL_OFFICE_BEARERS = [
  // Executive Leadership (1–13)
  { id: 1, category: "Executive Leadership", title: "The Vanguard (President)" },
  { id: 2, category: "Executive Leadership", title: "The Tactician (Vice President)" },
  { id: 3, category: "Executive Leadership", title: "The Orchestrator (Secretary)" },
  { id: 4, category: "Executive Leadership", title: "Deputy Orchestrator (Vice Secretary)" },
  {
    id: 5,
    category: "Executive Leadership",
    title: "The Vanguard Envoy (Public Response & Resource / Social Media Handler)"
  },
  { id: 6, category: "Executive Leadership", title: "The Groundbreaker (Events & Operations Manager)" },
  {
    id: 7,
    category: "Executive Leadership",
    title: "Deputy Groundbreaker (Vice Events & Operations Manager)"
  },
  { id: 8, category: "Executive Leadership", title: "The Steward (Treasurer)" },
  { id: 9, category: "Executive Leadership", title: "Deputy Steward (Vice Treasurer)" },
  { id: 10, category: "Executive Leadership", title: "The Cultivator (HR & Community Manager)" },
  {
    id: 11,
    category: "Executive Leadership",
    title: "Deputy Cultivator (Vice HR & Community Manager)"
  },
  { id: 12, category: "Executive Leadership", title: "The Chronicler (Social Media & Content Lead)" },
  {
    id: 13,
    category: "Executive Leadership",
    title: "Deputy Chronicler (Vice Social Media & Content Lead)"
  },

  // Technical Leadership (14–20)
  { id: 14, category: "Technical Leadership", title: "The Sentinel (Cybersecurity Lead)" },
  { id: 15, category: "Technical Leadership", title: "The Realm Builder (Full Stack Architect – Lead)" },
  { id: 16, category: "Technical Leadership", title: "The Nexus Architect (Cloud & AWS Lead)" },
  { id: 17, category: "Technical Leadership", title: "The Neural Architect (AI Systems Architect – Lead)" },
  { id: 18, category: "Technical Leadership", title: "The Insight Tracker (Data Intelligence Lead)" },
  { id: 19, category: "Technical Leadership", title: "The Workflow Architect (Low-Code & No-Code Lead)" },
  {
    id: 20,
    category: "Technical Leadership",
    title: "The Venture Catalyst (Entrepreneurship & Start-up Lead)"
  },

  // Student Representatives (21–23)
  { id: 21, category: "Student Representatives", title: "The Beacon Envoy (Senior Representative)" },
  { id: 22, category: "Student Representatives", title: "The Ascendant Envoy (Sophomore Representative)" },
  { id: 23, category: "Student Representatives", title: "The Initiate Envoy (Freshman Representative)" }
].map((entry) => ({
  ...entry,
  holderName: "",
  department: "",
  section: "",
  year: "",
  description: "",
  image: "",
  password: DEFAULT_CREDENTIAL,
  passwordUpdatedAt: null,
  passwordUpdatedBy: "Default",
  lastLoginAt: null
}));

export const INITIAL_ACHIEVEMENTS = [
  {
    title: "Example: 1st Place — Smart Campus Hackathon",
    category: "Hackathon",
    date: "DEC 2026",
    achievedBy: "KALAM Student Squad (Example)",
    description:
      "This is a sample achievement entry. Log in as #01 The Vanguard (President) to edit, replace, or delete this example and add real KALAM club achievements.",
    image: "./achievement-example.svg",
    createdBy: "The Vanguard (President)",
    createdById: 1
  }
];
