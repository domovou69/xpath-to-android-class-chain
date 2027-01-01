---
name: dashboard
description: Update the private dashboard artifact of this project from GitHub, the task files and the backlog. Used by /dashboard, /issue and /idea.
---

The page is a view: never edit it by hand and never write data into it that the script did not read.

1. `node audit/dashboard.js`. It fetches, writes `_dashboard/index.html` and prints one line of totals. It failed: publish
   nothing and say why; the old page keeps its old time.
2. `.env.local` has `DASHBOARD_URL=<link>`: publish the file to that artifact with `publish_files` (`as` `index.html`;
   `get_artifact` gives `base_version`; `list_files` once per session).
3. No such line: publish a new artifact (title `Android converter dashboard`, icon `chart`) and add the line to
   `.env.local`. The link stays out of the repository. The artifact stays private.
4. The session has no artifact tools: give the path of the file and say that the online page was not updated.

Answer with the totals line and the link, nothing else.
