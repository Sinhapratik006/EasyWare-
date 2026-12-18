export const STEPS = [
  {
    id: "basics",
    title: "Personal Info",
    subtitle: "Your name and contact details",
    fields: [
      {
        key: "fullName",
        label: "Full Name",
        placeholder: "e.g. Alex Morgan",
        type: "text",
        required: true,
      },
      {
        key: "email",
        label: "Email Address",
        placeholder: "alex@example.com",
        type: "email",
        required: true,
      },
      {
        key: "phone",
        label: "Phone Number",
        placeholder: "+91 XXXXXXXXXX",
        type: "tel",
      },
      {
        key: "location",
        label: "Location",
        placeholder: "City, State, Country",
        type: "text",
      },
    ],
  },
  {
    id: "links",
    title: "Online Presence",
    subtitle: "Add your professional profiles",
    fields: [
      {
        key: "github",
        label: "GitHub Profile",
        placeholder: "https://github.com/username",
        type: "url",
      },
      {
        key: "linkedin",
        label: "LinkedIn Profile",
        placeholder: "https://linkedin.com/in/username",
        type: "url",
      },
      {
        key: "portfolio",
        label: "Portfolio / Website",
        placeholder: "https://yoursite.com",
        type: "url",
      },
    ],
  },
  {
    id: "summary",
    title: "Professional Summary",
    subtitle: "Two or three sentences about your background",
    fields: [
      {
        key: "summary",
        label: "Summary",
        placeholder:
          "A passionate software engineer with 5+ years of experience...",
        type: "textarea",
        rows: 5,
      },
    ],
  },
  {
    id: "experience",
    title: "Work Experience",
    subtitle: "List your most recent role first",
    isArray: true,
    arrayKey: "experience",
    arrayFields: [
      {
        key: "title",
        label: "Job Title",
        placeholder: "Senior Engineer",
        type: "text",
      },
      {
        key: "company",
        label: "Company",
        placeholder: "Acme Corp",
        type: "text",
      },
      {
        key: "startDate",
        label: "Start Date",
        placeholder: "Jan 2022",
        type: "text",
      },
      {
        key: "endDate",
        label: "End Date",
        placeholder: "Present",
        type: "text",
      },
      {
        key: "description",
        label: "Responsibilities",
        placeholder: "• Led development of...\n• Reduced load times by 40%...",
        type: "textarea",
        rows: 4,
      },
    ],
  },
  {
    id: "education",
    title: "Education",
    subtitle: "Your academic background",
    isArray: true,
    arrayKey: "education",
    arrayFields: [
      {
        key: "degree",
        label: "Degree",
        placeholder: "B.S. Computer Science",
        type: "text",
      },
      {
        key: "school",
        label: "School/University",
        placeholder: "MIT",
        type: "text",
      },
      {
        key: "year",
        label: "Graduation Year",
        placeholder: "2020",
        type: "text",
      },
      {
        key: "gpa",
        label: "GPA (optional)",
        placeholder: "3.8 / 4.0",
        type: "text",
      },
    ],
  },
  {
    id: "skills",
    title: "Skills",
    subtitle: "Tools and abilities relevant to the job",
    isSkills: true,
    fields: [
      {
        key: "skills",
        label: "Skills",
        placeholder:
          "e.g. React, Node.js, Python — press Enter or comma to add",
        type: "tags",
      },
    ],
  },
  {
    id: "projects",
    title: "Projects",
    subtitle: "Work you want employers to see",
    isArray: true,
    arrayKey: "projects",
    arrayFields: [
      {
        key: "name",
        label: "Project Name",
        placeholder: "My Awesome App",
        type: "text",
      },
      {
        key: "tech",
        label: "Technologies",
        placeholder: "React, Firebase, Tailwind",
        type: "text",
      },
      {
        key: "link",
        label: "Project Link",
        placeholder: "https://github.com/...",
        type: "url",
      },
      {
        key: "description",
        label: "Description",
        placeholder: "Built a full-stack app that...",
        type: "textarea",
        rows: 3,
      },
    ],
  },
  {
    id: "achievements",
    title: "Achievements",
    subtitle: "Awards and recognition",
    isArray: true,
    arrayKey: "achievements",
    arrayFields: [
      {
        key: "title",
        label: "Achievement Title",
        placeholder: "Employee of the Year",
        type: "text",
      },
      {
        key: "org",
        label: "Organization",
        placeholder: "Google",
        type: "text",
      },
      { key: "year", label: "Year", placeholder: "2023", type: "text" },
      {
        key: "description",
        label: "Description (optional)",
        placeholder: "Recognized for...",
        type: "textarea",
        rows: 2,
      },
    ],
  },
  {
    id: "certifications",
    title: "Certifications",
    subtitle: "Credentials & licenses",
    isArray: true,
    arrayKey: "certifications",
    arrayFields: [
      {
        key: "name",
        label: "Certification Name",
        placeholder: "AWS Solutions Architect",
        type: "text",
      },
      {
        key: "issuer",
        label: "Issued By",
        placeholder: "Amazon Web Services",
        type: "text",
      },
      { key: "year", label: "Year", placeholder: "2023", type: "text" },
      {
        key: "link",
        label: "Credential URL (optional)",
        placeholder: "https://...",
        type: "url",
      },
    ],
  },
  {
    id: "languages",
    title: "Languages",
    subtitle: "Technical & spoken languages",
    isSkills: true,
    fields: [
      {
        key: "languages",
        label: "Languages",
        placeholder: "e.g. English (Native), Spanish (B2), Python, Go",
        type: "tags",
      },
    ],
  },
];

export const TOTAL_STEPS = STEPS.length;
