# iso-office

**English** | [Українська](README.uk.md)

An isometric mini-office for the Claude Code desktop app. Every project folder is a room, every session is a worker.

- **Working sessions** sit at a desk and type: the monitor is lit and a speech bubble with three dots floats over their head.
- **Sessions that just finished** stand at their desk with a raised hand and a "!" until you look at them. The **ок** ("ok") button, or **усі побачені** ("all seen"), clears it.
- **Idle sessions** leave their desk: they walk to the coffee machine, chat in pairs or sit on the sofa. When a session changes state, the worker walks between the desk and the break area.
- **Sessions idle for more than three days** go home: they are counted on the room's label instead of being drawn. A project with no session newer than that is not shown at all.
- **Click a worker** (or its title in the list below) to open an accordion under that chat: its state and how long it has lasted, what it cost, its tokens, the context fill, the model, the number of turns, how long it has run, the code it changed, the branch, the PR and the folder. Click again to close it. Cost and tokens are as of the end of the last turn.
- **Helper agents.** When a chat has handed work to helper agents inside its turns (the `Agent` tool: Explore, Plan, general-purpose, your own agents), the same accordion names each helper: its kind, **the model it really ran on**, the task it was given, and whether it is at work, quiet or over. Under one that is at work it says the call it is in the middle of («Read galaxy.ts»). The ones at work come first; eight are named and the rest counted. While one is at work the accordion is read again every few seconds, not every half minute.
- **The arrow** after a chat's project name opens that chat (its tooltip reads **Перейти в чат**, "Go to chat"). A finished session also has a tick that marks it as seen.
- **Click a room's name** to look at that room alone, larger. **The funnel button** at the top opens a dropdown of projects with checkboxes: tick the ones to show (none ticked: all of them).
- **The «+» by a project's name** opens a new session in that project's folder, ready for your first message (it uses the app's own `claude://code/new?folder=…` link, as its «New Claude Code Session» menu entry does). It has a tooltip, and is shown for projects and for the coworking room (which has no folder: the app starts the session where it starts one by default), not for the remote office. The app asks once per folder whether to trust it (it keeps its own list of folders trusted for links from outside); after you agree it does not ask again. If the link cannot be opened, the reason is shown under the picture.
- **Under the picture** the sessions are listed in groups, each with a title and its project name under it: **with an error** (red, always first: a chat whose last reply was an API error such as a refused sign-in, with what went wrong beside it), **waits for a decision** (pink: the agent has put a question with options, or a plan to approve, to you and waits), **needs an answer** (orange: a plain ask, such as a permission), **needs a decision** (gold: the chat has stopped on a question to you, such as «What do we do with the rest?», and nothing blocks on it; its question is under its name), **waits for another agent** (lilac, with a line saying what it waits for: a chat it started that is still running, or a colleague chat it asked something and has not heard back from, such as «Unity (chat name)» when it asked for the Unity editor), **plan unfinished** (teal: a chat that stopped with a step of its list of tasks undone, and waits for nothing else, with «plan 3/7» beside it), **in progress** (soft blue), **finished, waiting** (soft green). When a room is chosen at the top, only its sessions are listed.

The pane fills the width of the panel and grows when you widen it. Hover over a worker for a tooltip.

**Three tabs** sit at the top of the pane: **Огляд** ("Overview": the picture and its lists), **Легенда** ("Legend") and **Налаштування** ("Settings"). The legend lists every state (with an error, waits for a decision, needs an answer, needs a decision, waits for another agent, waits for a background task, plan unfinished, in progress, finished, idle, gone home), each in its own colour and glyph, with what it means and how it is drawn in the theme you are in, then the marks that are not states (the PR ring, the size of the system, the planets and so on). Its titles and colours are read from the lists themselves, so they cannot drift apart. `/office legend` opens the pane on that tab.

When exactly one project is ticked in the filter, two more tabs appear after **Огляд**: **Задачі** ("Tasks") and **Плани** ("Plans", below). It shows that project's backlog as a table: a number and a name, grouped by category (one category per file). Only the open tasks are listed; the closed ones of a category are folded under "Закриті · N" and open with a click. Pressing a name replaces the table with that task: its name as a heading a step larger than the text, and a row below it the rest of the task drawn as markdown, with a **← До таблиці** ("Back to the table") button above. A task whose plan has stages and a "next stage" line shows **План n/m** in soft blue (stages done of all stages). Before the name of a task (and of a plan, on **Плани**, and in the opened task or plan) is a **⧉** button: it copies to the clipboard the name and the full path of its file (for a task also its number and the full path of the plan it names), so that the text can be given to an agent as it is. The small **ⓘ** button above the table opens the rules an agent must follow to keep tasks where and as the pane reads them (below). The tab is drawn from the tasks alone, not from the office that is polled all the time, so a poll does not redraw it. A project with no `agents/tasks` folder says so, and **i** still shows how to start one. The tab goes away when the choice in the filter changes to none or to several projects.

**Плани** lists the plans of that project: the files `agents/architecture/<folder>/<name>-plan.md` (a `-steps.md` goes with its plan and is not listed), grouped by folder, the folder's name in the accent colour. A plan shows its name, the **Статус:** line it keeps at the top, as it is written and cut short, and **План n/m** in soft blue where it says how far it has got (its `## КОД.N …` or `### КОД.N — …` stages and the `Далі:` line, as for a task). A plan that says it is finished is folded under **Завершені · N** in its group, as the closed tasks are, and a click opens the fold; the number beside a folder's name counts the plans not finished. A plan is finished when its `Далі:` line has no stage left, or its status begins with «зроблено», «виконано», «реалізовано» or «закрито», or says «план виконано / закрито / завершено», or says «КОД.a–КОД.b зроблено» with КОД.b the last stage the plan itself lists. A status that says less («узгоджено», «у коді», a few stages done) does not hide the plan: it is never taken for finished by a guess. The small **ⓘ** button above the list opens the rules for an agent: where a plan lies, how to write its stages and the `Далі:` line, and the exact terms of a plan's finish (the three conditions above). Pressing a name opens the plan as markdown under its heading, with a **← До списку** button.

Above an opened plan, and above an opened task that names a plan, is **Запитати про стан плану** ("Ask about the plan's state"): it opens a new session in the project's folder with a first message ready, asking the agent to look at the plan's state and whether it still holds, and, if it does not, to offer to bring it up to date (switching the model to Opus) or to close the task as no longer needed, putting anything to agree on as a question with options and its own pick. The message names the plan and the full path of its file, and each task that names the plan. The app's link cannot choose the model: pick **Sonnet · High** in the new session before you send it. The button is not shown on the phone.

**Settings** hold the theme and the project filter. The theme is chosen by a button: **Відсутня** ("none": no picture is drawn, only the lists of sessions under the tabs; the legend then tells the states without how they are drawn), **Офіс** (the isometric office) or **Галактика** (the galaxies, the default). The choice is written to `iso-office.json` in Claude's folder (`CLAUDE_CONFIG_DIR`, else `~/.claude`) and is read again when a session starts, so it outlives a restart. The projects ticked in the filter are kept there too, so they stay ticked after a restart; a project that is no longer in the office is passed over. The file is plain JSON, `{ "theme": "galaxy", "rooms": [] }` (`rooms`: the keys of the projects ticked, none: all), and may be edited by hand; a missing, spoiled or unknown value is the default. If it cannot be written, the reason is shown under the buttons and the choice holds for the session. A session that is already open reads the file only at its start.

## The galaxies theme

The galaxies are the default picture. The **Налаштування** tab (a dropdown of themes) or `/office theme` switches to the isometric office (and back), or to no picture. The bar with the tabs at the top is black with a white line under it; its buttons are bare white labels, and the chosen tab has a neon pink glow on both sides, bright at the edge and fading towards the label. The list under it, the accordion and the clicks work the same.

- **A project is a galaxy**, a session is a **star** in it. A project's sessions idle for more than three days are dim points in its halo, counted under its name («згаслих»).
- **The star's colour is the colour of its list**: red with an error (a ragged flash), pink when the agent waits for your decision (a beacon ring of the same colour, and the whole system is lit by a soft pink disc that slowly breathes inside a dashed rim, with a «чекає рішення» badge over it, so that it is seen from afar; the tooltip, the list, the details and the line under the galaxy's name say whether it is a question or a plan), orange when it needs an answer (a beacon ring that opens wider the longer you have been kept waiting), lilac when it waits for another agent (a dashed ring turns slowly round it and a flowing line with an arrow runs to each star it waits for, even in another galaxy; the star that is waited for has a solid ring, and its tooltip names who waits), soft blue while it works (two white arcs turn round it, so it reads on the blue sky; a lilac diamond goes slowly round far out when the call it is in the middle of is to a tool of an MCP server that has not answered yet, and the tooltip, the list and the details name the server and the tool), lilac as well when it has stopped but waits for what it started in the background (a command, a monitor, a background agent: a diamond goes round it, and the tooltip, the list and the details name each task, marking one that goes to an MCP server), soft green when it has finished and waits for you, pale white when it merely idles (it fades through the day). A ring round a star is an open pull request; a short flash is a change of state.
- **The size of the system is how much its context holds** (what the chat's last reply was given to read), in five steps from under 20k tokens to over 400k: the more it holds, the bigger the star and, with it, its planets and orbits. **The cloud round it is how much it has read from the cache.**
- **A plan is planets.** A session that keeps a task list has one planet per step: a step done is joined to its star, the step under way pulses (while the session is working: a stopped session's planet stays still and takes the colour of the reason it stopped), a step to come is a dashed outline. When all the steps are done the orbit closes into a ring. With several galaxies on the screen the plan is drawn as a ring of marks round the star, one per step; choose a galaxy to see the planets.
- **Sessions started by another** stand beside it, in the same cluster.
- The list under the picture shows «план 3/7» for each chat that has a plan, and the accordion lists every step with its mark (✓ done, ▶ under way, ○ to come).

The plan, the context and the tokens are read from each chat's transcript, from where the last read stopped (so big transcripts cost a read once), at most every 20 seconds for a chat that is running.

## Install

At the prompt of a terminal session:

```
/plugin install iso-office --marketplace astheras/claude-iso-office
```

From a shell:

```
claude plugin install iso-office --marketplace astheras/claude-iso-office
```

In the desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `astheras/claude-iso-office`, then **Add plugin**.

## Use

| Command | What it does |
| --- | --- |
| `/office` | opens the Office pane |
| `/office mute`, `/office unmute` | turns the "session finished" toasts off and on |
| `/office legend` | opens the pane on the Legend tab, which explains every state |
| `/office theme [none\|office\|galaxy]` | chooses the picture: none, the office or the galaxies (no argument: between the galaxies and the office; from none, to the galaxies). Saved to the settings file |
| `/office settings` | opens the pane on the Settings tab |
| `/office seen` | marks everyone who is waiting as seen |
| `/office debug` | shows the click areas as blocks (use it if clicks land beside the workers) |

## Compatibility

This is a **Claude Code** plugin, not a general tool. It uses Claude Code's plugin hooks and drawing API, and reads the session list from the Claude Code desktop app. It does not work with ChatGPT or other assistants: they have no such plugin API and no list of sessions for it to read. The scene drawing (`hooks/floor.ts`, `hooks/figures.ts`, `hooks/iso.ts`, `hooks/galaxy.ts`) is plain TypeScript that turns a list of rooms and workers into an SVG, so it can be reused elsewhere if you supply the data yourself.

## Limits

- It needs the **Claude Code desktop app** (it reads `list_sessions` from the app's session-management tools). In a plain terminal there is no picture, only a text roster.
- The interface text is in Ukrainian. The strings are in `hooks/data.ts` and `hooks/register.tsx`.
- **Запитати про стан плану** opens the new session the way the **+** by a project does, through the app's own `claude://code/new` link run by `cmd /c start`, now with the first message as `q`; the whole link is letters, digits and `%XX`, and the one `&` in it goes to `cmd` as `^&`. A message too long for a command line (over 8000 characters with the folder) is not sent and the tab says so. Whether the app sends that message at once or leaves it in the box to be sent is the app's.
- The **Плани** tab reads the folders of `agents/architecture` in the project's folder (two listings deep) and each `<name>-plan.md` in them with the app's file access, no extra process, no more often than every 30 seconds while the tab is open; a plan whose file time has not changed is not read again. A plan's status is its first line that begins with `**Статус`: the bold part after its colon, else the rest of the line. Nothing is written there; a folder or a file that cannot be read is skipped, and a missing `agents/architecture` is told on the tab.
- The **Задачі** tab reads the files `agents/tasks/task_<category>.md` in the project's folder (the folder its sessions are started in) with the app's file access, no extra process, and no more often than every 30 seconds while the tab is open. A task is a top-level checkbox line (`- [ ]` open, `- [x]` closed); an indented one is a part of the task above it. Its name is the bold lead of the line, else the first sentence, cut to 200 characters; a name wider than the pane goes on to the next line; the number is its place in its list. A task's own plan, named with the word «План» (`План — agents/architecture/…-plan.md`; a plan mentioned in passing, in lower case, is another work's), is read too (again only when its file changes): its stages are the headings `## КОД.N …` or `### КОД.N — …`, and the stages before the one its first `Далі: КОД.N` line names are done (`Далі: — план завершено` means all). A plan with no such line or no such headings shows no badge: the count is not guessed. Nothing is ever written there. A file that cannot be read is skipped; a missing folder is told on the tab.
- The arrow that opens a chat runs `cmd /c start` on the chat's `claude://` link, so it works on **Windows** only.
- The accordion's cost, tokens and turn count are read from the app's own files (the chat's record under `Claude-Data` and the last `cost-state` line of its transcript in `~/.claude/projects`) by a short PowerShell run, also **Windows** only. If a file cannot be read, those lines are left out; the rest still shows.
- The helper agents are read from the folder Claude keeps beside a chat's transcript (`<chat>/subagents/`), by the same PowerShell run: each helper's small `.meta.json` whole (kind, task, `finished`), and only the last 40 lines of its transcript for the model and the call it is in (a line over 6000 characters, which holds a copy of a file, is passed over). A helper not marked finished whose transcript has not been written to for ten minutes is shown as «без руху» (quiet), not at work: it may have been cut off, or be in one long command. The model is the one its own transcript says; while that is not known, the alias the caller asked for (`haiku`), marked «(запит)». They are shown in the accordion of the chat that is open, not in the lists or the pictures. A chat started from another chat (the «стажер» stars) is a session of its own and is unchanged.
- The click areas over the picture are placed in the pane's character cells, measured for the default desktop font (a cell is about 7.5 px wide and 20 px tall). With another font size they can be off; `/office debug` shows where they are.
- The app does not tell a plugin that a session is waiting for you. "Finished, waiting" means: it was running, then stopped, and you have not pressed **ок** yet (it fades after 30 minutes).
- "With an error" is read from the end of the chat's transcript (`~/.claude/projects`, the last 256 KB) by a short PowerShell run, **Windows** only: a chat is in error when it has stopped and its last reply is flagged as an API error. Each chat is read once per activity, not on every poll, and the error clears itself when the chat answers again. If a transcript cannot be read, that chat is simply not marked.
- "Needs an answer" is read from the status that each running chat keeps in `~/.claude/sessions/*.json` (`waiting`: a permission or a question). If that file cannot be read, the group stays empty and nothing else changes.
- "Needs a decision" is a chat that has stopped (it is not running) after a turn that ended on a question to you: the wrap-up box's question, which the app keeps in the chat's own record (`%LOCALAPPDATA%\Claude-Data\…\<chat>.json`, `turnWrapUp.needsUser`) and no list of sessions shows. When the chat's own record keeps no question (a chat started from another one may not), the question is read from the wrap-up call the transcript ends on, as long as the person has not written since. Nothing is blocked (the registry says idle, no call is open), so it is neither of the two groups above; it stands ahead of the waits and of an unfinished plan, for the next move is yours. It goes when the chat's next turn ends without a question. A chat that has not been touched for three days is not shown at all.
- "Waits for a decision" is a chat in that state whose transcript (the end of it, read with the plan) ends on a call that nothing has answered: `AskUserQuestion` (a question with options) or `ExitPlanMode` (a plan to approve). Both must hold, so a stale call in a transcript never lights a star by itself. A chat blocked for any other reason stays in "Needs an answer".
- **Where Claude's files are.** The transcripts and the registry are read from `CLAUDE_CONFIG_DIR` when it is set, else from `%USERPROFILE%\.claude`; a folder moved to another disk with a junction left at the old place works as before. The app's own record of each chat (`%LOCALAPPDATA%\Claude-Data`) is read where the app keeps it: its README asks that it is neither moved nor renamed.
- Sessions started from another one (forks) are drawn smaller.
- A chat's plan is rebuilt from the task-list calls of its transcript (`update_plan` and the wrap-up that checks the list off), by a short PowerShell run, **Windows** only. A chat with no transcript on this machine (a cloud chat) has no plan and no token sizes: its star is drawn plain. The end of a turn marks the whole list done, as the app does.
- The galaxies need the drawing surface to support gradients, blur, noise, masks and animation; the desktop pane does.

## Develop

```
claude plugin test .
claude plugin validate .
```

The tests cover the session states and transitions (`hooks/data.test.ts`), the office scene (`hooks/floor.test.ts`), the galaxies (`hooks/galaxy.test.ts`), the plan read from a transcript (`hooks/plan.test.ts`, `hooks/sketch.test.ts`) and the pane (`hooks/register.test.tsx`). The engine writes `.claude-plugin/types/` when the plugin loads; it is not committed.

Keep `README.md` and `README.uk.md` in step: a change to one is made to the other.

## Licence

MIT
