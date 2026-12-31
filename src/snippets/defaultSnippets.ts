import type { SnippetCategoryId, VaultSnippet } from '../types';

export const SNIPPET_CATEGORIES: Array<{
  id: SnippetCategoryId;
  label: string;
}> = [
  { id: 'introductions', label: 'Introductions' },
  { id: 'emails', label: 'Email Templates' },
  { id: 'job_answers', label: 'Job Answers' },
  { id: 'projects', label: 'Project Descriptions' },
  { id: 'ai_prompts', label: 'AI Prompts' },
  { id: 'code', label: 'Code Snippets' },
  { id: 'links', label: 'Quick Links' },
  { id: 'general', label: 'General' },
];

export function createStarterSnippets(timestamp: string = new Date().toISOString()): VaultSnippet[] {
  return [
    {
      id: 'snip_intro',
      title: 'Professional Introduction',
      shortcut: '/intro',
      content:
        'Hi! I am a software developer focused on building fast, accessible web applications with TypeScript, React, and modern cloud tooling.',
      category: 'introductions',
      tags: ['bio', 'about', 'networking'],
      isFavorite: true,
      isBuiltIn: true,
      usageCount: 0,
      lastUsedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: 'snip_github',
      title: 'GitHub Profile Pitch',
      shortcut: '/github',
      content: 'Explore my open-source projects and code samples at: https://github.com/username',
      category: 'links',
      tags: ['github', 'code', 'links'],
      isFavorite: false,
      isBuiltIn: true,
      usageCount: 0,
      lastUsedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: 'snip_linkedin',
      title: 'LinkedIn Connect Note',
      shortcut: '/linkedin',
      content: 'Connect with me on LinkedIn: https://linkedin.com/in/username',
      category: 'links',
      tags: ['linkedin', 'networking'],
      isFavorite: false,
      isBuiltIn: true,
      usageCount: 0,
      lastUsedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: 'snip_skills',
      title: 'Core Technical Skills',
      shortcut: '/skills',
      content:
        'Languages & Stack: TypeScript, JavaScript, React, Node.js, Tailwind CSS, SQL, Git, and REST APIs.',
      category: 'job_answers',
      tags: ['skills', 'resume', 'stack'],
      isFavorite: true,
      isBuiltIn: true,
      usageCount: 0,
      lastUsedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: 'snip_projects',
      title: 'Featured Project Highlight',
      shortcut: '/projects',
      content:
        'Built an offline-first productivity workspace using React, TypeScript, Web Crypto encryption, and automated testing with Vitest.',
      category: 'projects',
      tags: ['projects', 'portfolio', 'job'],
      isFavorite: false,
      isBuiltIn: true,
      usageCount: 0,
      lastUsedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: 'snip_objective',
      title: 'Career Objective',
      shortcut: '/objective',
      content:
        'Seeking a challenging software engineering role where I can design reliable user-facing products, write maintainable code, and learn with a strong engineering team.',
      category: 'job_answers',
      tags: ['objective', 'career', 'application'],
      isFavorite: false,
      isBuiltIn: true,
      usageCount: 0,
      lastUsedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
  ];
}
