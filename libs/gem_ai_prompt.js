import { applyGemAiTextExclusions } from "./gem_ai_text_exclusions.js";
import { cleanExtractedText } from "./text_clean.js";

const GEM_SCOPE_RULES = `Mark 'In Scope' Only If Strictly All Items Asked Fall To Following Else Mark 'Out Of Scope' , With Appropriate Comment Of Decision :-

1) Website development
2) Web application development
3) Custom software development
4) Mobile application development (Android and iOS)
5) Desktop application development
6) API development and integration
7) AR/VR application development
8) IoT software development
9) Software customization and implementation
10) AI & LLM application development and integration
11) Model Context Protocol (MCP) server & client development
12) AI agent & workflow automation development
13) Custom data backup software design and development
14) ERP software development
15) CRM software development
16) University Management System (UMS) development
17) Learning Management System (LMS) development
18) HRMS and Payroll software development
19) E-learning and Online Examination software development
20) Document Management System development
21) Project Management software development
22) Inventory Management System (IMS) development
23) Supply Chain Management (SCM) software development
24) IT Service Management (ITSM) software development
25) Material Requirements Planning (MRP) software development
26) Website maintenance and AMC
27) Software maintenance and AMC
28) Web application maintenance and AMC
29) Mobile application maintenance and AMC
30) Software technical support
31) Website redesign and modernization
32) Application performance optimization
33) Database performance optimization
34) Cloud hosting services
35) Cloud infrastructure management
36) Website and application hosting
37) Server assembly and configuration
38) Server installation and deployment
39) Database installation and administration
40) MySQL database services
41) Microsoft SQL Server services
42) MongoDB database services
43) Docker deployment and management
44) Nginx configuration and management
45) Data backup and replication solutions
46) CDN hosting services
47) VPS hosting services
48) Dedicated server hosting services
49) Web application hosting services
50) SSL/TLS certificate supply and installation
51) Cybersecurity services
52) Cybersecurity auditing
53) Vulnerability Assessment and Penetration Testing (VAPT)
54) Web application security testing
55) Mobile application security testing
56) OWASP Top 10 security assessment
57) ISO 27001 ISMS implementation and consultancy
58) ISO 27001 information security training
59) Antivirus software supply
60) Endpoint security software supply
61) Email security solutions
62) SSL/TLS certificate supply
63) Laptops / Notebooks
64) Desktop computers
65) All-in-One computers
66) Assembled desktop computers
67) White-label desktop computers
68) High-performance workstations
69) Engineering workstations
70) Mini PCs
71) Thin clients
72) Servers (Rack and Tower)
73) Monitors
74) Interactive flat panels
75) TVs / commercial displays
76) RAM (memory modules)
77) Mice
78) Keyboards
79) Hard Disk Drives (HDD)
80) NAS Drive HDDs
81) Solid State Drives (SSD - SATA & NVMe)
82) External drives and related storage components
83) Pendrives / flash drives
84) Mouse pads
85) Basic IT accessories (VGA cables, USB cables, Power cables, USB hubs, Power banks, cable organizers, card readers, cleaning kits, simple stands)
86) General OS & office software licensing
87) OS software licensing
88) Office software licensing
89) Video & web conferencing software
90) Cloud-based communication & enterprise collaboration software
91) AI software, developer tools & subscriptions
92) Specialized, creative & domain software / subscriptions
93) Ready / off-the-shelf data backup software
94) IT manpower
95) Computer Operator
96) Software developer manpower
97) IT technical consultant
98) Software architect
99) IT project manager
100) Software tester and QA engineer
101) Database administrator
102) System administrator
103) Network administrator
104) Computer data entry operator
105) Digital marketing services
106) Digital content management and publishing
107) Social media management
108) Facebook page management
109) Instagram account management
110) YouTube channel management
111) LinkedIn page management
112) Search engine optimization`;

const GEM_QUANTITY_SCOPE_RULES = `Mark 'Out Of Scope' If Tender's Category Category & Asked Quantity Does Not Match

63) Laptops / Notebooks -> Max 150 units
64) Desktop computers -> Max 250 units
65) All-in-One computers -> Max 250 units
66) Assembled desktop computers -> Max 250 units
67) White-label desktop computers -> Max 250 units
68) High-performance workstations -> Max 50 units
69) Engineering workstations -> Max 50 units
70) Mini PCs -> Max 250 units
71) Thin clients -> Max 500 units
72) Servers (Rack and Tower) -> Max 25 units
73) Monitors -> Max 250 units
74) Interactive flat panels -> Max 100 units
75) TVs / commercial displays -> Max 100 units
77) Mice -> Max 1,000 units
78) Keyboards -> Max 1,000 units
79) Hard Disk Drives (HDD) -> Max 500 units
80) NAS Drive HDDs -> Max 500 units
81) Solid State Drives (SSD - SATA & NVMe) -> Max 500 units
82) External drives and related storage components -> Max 500 units`;

const GEM_ELIGIBILITY_RULES = `Definitions
- Service Bid: Any tender strictly for services, implementations, support, staffing, hosting, security audits, or marketing (HammerByte acts as OEM and Supplier).
- Product Bid: Any tender for physical IT hardware, components, accessories, or off-the-shelf software/licenses (HammerByte acts as Supplier; third-party OEM allowed). If a tender contains both products and services, classify and screen it as a Product Bid.

1)Universal – NOT ELIGIBLE
1.1) Past experience > 2 years without MSME exemption.
1.2) Turnover > ₹6.5 Lakh without turnover exemption.
1.3) Physical sample submission required.
1.4) Mandatory offline pre-bid outside Gujarat.
1.5) Mandatory offline pre-bid inside Gujarat within next 12 hours.
1.6) Tender restricts participation to an explicit list of organizations and HammerByte is not listed.
1.7) Mandatory physical stamp paper non-blacklisting affidavit required.

Service Bid (HammerByte is OEM and Supplier) – NOT ELIGIBLE
1) HammerByte office/branch/helpdesk required outside Gujarat.
2) CMMI Level 3+ required.
3) Any ISO certification other than ISO 9001 or ISO 27001 required.
4) EPF/ESIC registration, employee-wise PF records, PF payment challans, or salary slips required.

Product Bid (HammerByte is Supplier; third-party OEM allowed) – NOT ELIGIBLE
1) Tender restricted exclusively to manufacturers or OEMs.`;

const GEM_OUTPUT_INSTRUCTION = `---
Evaluate the bid document and the Scope of Work / specification documents above against the three rule sets (Scope, Quantity Scope, Eligibility).
Decide in this order and stop at the first match:
1. If the Scope rules or the Quantity Scope rules mark the tender 'Out Of Scope' -> action "out_of_scope".
2. Else if any NOT ELIGIBLE condition of the Eligibility rules applies -> action "ineligible".
3. Else if every rule is satisfied -> action "in_scope".
4. Else if the documents do not give enough information to decide -> action "requires_review".
Respond ONLY with valid JSON (no markdown, no code fences):
{"status":"<short assessment>","description":"<brief reason naming the rule that decided it>","action":"<decision>"}
"action" must be exactly one of: in_scope, out_of_scope, ineligible, requires_review.`;

export const GEM_AI_PLACEHOLDER_BID = "${bid}";
export const GEM_AI_PLACEHOLDER_SCOPE = "${scope_documents}";

const NOT_AVAILABLE = "(not available)";

export const GEM_AI_DEFAULT_PROMPT_TEMPLATE = [
    GEM_SCOPE_RULES,
    GEM_QUANTITY_SCOPE_RULES,
    GEM_ELIGIBILITY_RULES,
    `---\nBid document:\n${GEM_AI_PLACEHOLDER_BID}\n\nScope of Work / specification documents:\n${GEM_AI_PLACEHOLDER_SCOPE}`,
    GEM_OUTPUT_INSTRUCTION,
].join("\n\n");

/** The saved template, or the built-in default while none has been saved. */
export function effectiveGemAiPromptTemplate(saved) {
    return String(saved || "").trim() ? String(saved) : GEM_AI_DEFAULT_PROMPT_TEMPLATE;
}

/** Returns an error message, or null when the template carries both document placeholders. */
export function validateGemAiPromptTemplate(template) {
    const text = String(template || "");
    if (!text.trim()) return "The prompt is empty";
    for (const placeholder of [GEM_AI_PLACEHOLDER_BID, GEM_AI_PLACEHOLDER_SCOPE]) {
        if (!text.includes(placeholder)) return `The prompt must contain ${placeholder}`;
    }
    return null;
}

/**
 * Splits a tender's stored text ("--- Bid document ---" followed by one "--- <label> ---" section per
 * scope-of-work / specification document) into the bid text and the scope documents' text.
 */
export function splitGemTenderText(extractedText) {
    const text = String(extractedText || "").trim();
    const headers = [...text.matchAll(/^--- (.+?) ---$/gm)];
    if (!headers.length) return { bid: cleanExtractedText(text), scope: "" };
    const sections = headers.map((match, index) => ({
        label: match[1],
        body: cleanExtractedText(
            text.slice(match.index + match[0].length, headers[index + 1]?.index ?? text.length),
        ),
    }));
    const bid = sections
        .filter((section) => section.label === "Bid document")
        .map((section) => section.body)
        .join("\n\n");
    const scope = sections
        .filter((section) => section.label !== "Bid document" && section.body)
        .map((section) => `--- ${cleanExtractedText(section.label) || "Scope of Work / Specification Document"} ---\n${section.body}`)
        .join("\n\n");
    return { bid, scope };
}

/** Fills the placeholders in one pass, so tender text that happens to contain a placeholder is left alone. */
export function resolveGemAiPrompt({ template, extractedText, exclusions = [] }) {
    const split = splitGemTenderText(extractedText);
    // Exclusion rules (Scanner → AI analysis) cut standard boilerplate out of what is sent.
    const bid = applyGemAiTextExclusions(split.bid, exclusions);
    const scope = applyGemAiTextExclusions(split.scope, exclusions);
    const values = {
        "${bid}": bid || NOT_AVAILABLE,
        "${scope_documents}": scope || NOT_AVAILABLE,
    };
    const prompt = String(template || "").replace(/\$\{(?:bid|scope_documents)\}/g, (token) => values[token]);
    return { prompt, bid: values["${bid}"], scope: values["${scope_documents}"] };
}
