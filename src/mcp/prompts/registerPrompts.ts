import { z } from 'zod/v4';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

export function registerPrompts(server: McpServer): void {
  server.registerPrompt(
    'project_status_report',
    {
      title: 'Project Status Report',
      description: 'Guide an agent to build a status report from OpenProject data.',
      argsSchema: {
        projectId: z.string(),
        includeWorkPackages: z.boolean().optional().default(true),
      },
    },
    ({ projectId, includeWorkPackages }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Build a concise project status report for project ${projectId}. Read openproject://projects/${projectId}, use list_projects if you need project context, and ${
              includeWorkPackages
                ? 'use list_work_packages or run_query to summarize active, blocked, and overdue work packages.'
                : 'focus on project metadata only.'
            } Call get_api_operation if you need endpoint semantics. Highlight risks, stale items, dependencies, and suggested next actions.`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'work_package_triage',
    {
      title: 'Work Package Triage',
      description: 'Guide triage of work packages for a query or project.',
      argsSchema: {
        projectId: z.string().optional(),
        queryId: z.string().optional(),
      },
    },
    ({ projectId, queryId }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Triage incoming work packages${projectId ? ` for project ${projectId}` : ''}${queryId ? ` using saved query ${queryId}` : ''}. Use ${
              queryId ? `run_query(${queryId})` : 'list_work_packages'
            } to inspect candidates, then group items by urgency, missing ownership, blocked status, and dependency risk. Recommend concrete next actions and call out anything that should be postponed or escalated.`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'dependency_review',
    {
      title: 'Dependency Review',
      description: 'Guide dependency review using relation data.',
      argsSchema: {
        workPackageId: z.string().optional(),
      },
    },
    ({ workPackageId }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Review dependency health in OpenProject${workPackageId ? ` with focus on work package ${workPackageId}` : ''}. Use list_relations, get_work_package, and list_work_packages to identify blocked work, predecessor/successor chains, and risky or outdated links. Summarize dependency problems, likely impact, and recommended cleanup steps.`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'weekly_project_review',
    {
      title: 'Weekly Project Review',
      description: 'Guide a weekly project review using projects, work packages, and time entries.',
      argsSchema: {
        projectId: z.string(),
      },
    },
    ({ projectId }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Run a weekly review for project ${projectId}. Use openproject://projects/${projectId}, list_work_packages for the project, list_time_entries, list_versions, and list_memberships as needed. Summarize delivery movement, blocked items, workload signals, unresolved dependencies, and the most important follow-ups for the next week.`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'backlog_to_plan',
    {
      title: 'Backlog To Plan',
      description: 'Guide an agent from backlog review to an actionable plan.',
      argsSchema: {
        projectId: z.string().optional(),
        queryId: z.string().optional(),
      },
    },
    ({ projectId, queryId }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Turn backlog data into a practical plan${projectId ? ` for project ${projectId}` : ''}${queryId ? ` using saved query ${queryId}` : ''}. Use ${
              queryId ? `run_query(${queryId})` : 'list_work_packages'
            }, get_work_package for important items, and list_projects if portfolio context matters. Group work by urgency, dependency chain, and likely effort. Produce a short plan with what to start, what to defer, and what needs clarification.`,
          },
        },
      ],
    }),
  );
}
