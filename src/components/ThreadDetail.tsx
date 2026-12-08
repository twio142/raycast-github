// The issue/PR detail view, pushed with Show Details (⌘D): opening post and every reply as Markdown, metadata
// alongside (SPEC, "Issue and PR detail").

import { Action, ActionPanel, Color, Detail, Icon } from "@raycast/api";
import type { Issue } from "../api/types";
import { errorMessage } from "../lib/errors";
import { useThread } from "../lib/hooks";
import { SECOND_ACTION, SHORTCUTS } from "../lib/host";
import { buildThreadMarkdown, issueRef, placeholderMarkdown, threadFacts } from "../lib/thread";
import { toggleIssueSubscription } from "../lib/writes";
import { usePatched } from "../views/RepoMenu";
import { checkInfo } from "./items";

const STATE_COLOR: Record<string, Color> = {
  Open: Color.Green,
  Closed: Color.Red,
  Merged: Color.Purple,
  Draft: Color.SecondaryText,
};

const fullDate = (value?: string) => (value ? new Date(value).toLocaleString() : "");

export function ThreadDetail({ issue: given }: { issue: Issue }) {
  // Follows the Watch/Unwatch patches, which the list underneath gets through the cache.
  const issue = usePatched("issue", given) ?? given;
  const res = useThread(issue);
  const thread = res.data;
  const facts = threadFacts(issue, thread);
  const check = checkInfo(facts.checkState);
  const ref = issueRef(issue);
  const subscribed = issue.viewerSubscription === "SUBSCRIBED";

  const markdown = thread
    ? buildThreadMarkdown(thread)
    : res.error
      ? `${placeholderMarkdown(issue.title, false)}\n\nCouldn't load the thread: ${errorMessage(res.error)}`
      : placeholderMarkdown(issue.title, res.isLoading);

  return (
    <Detail
      isLoading={res.isLoading}
      navigationTitle={ref}
      markdown={markdown}
      metadata={
        <Detail.Metadata>
          <Detail.Metadata.TagList title="State">
            <Detail.Metadata.TagList.Item text={facts.state} color={STATE_COLOR[facts.state]} />
          </Detail.Metadata.TagList>
          <Detail.Metadata.Label title="Repository" text={`${issue.repository.nameWithOwner} #${issue.number}`} />
          {facts.author && (
            <Detail.Metadata.Label
              title="Author"
              text={facts.author}
              icon={facts.authorAvatar ? { source: facts.authorAvatar } : undefined}
            />
          )}
          {facts.labels.length > 0 && (
            <Detail.Metadata.TagList title="Labels">
              {facts.labels.map((l) => (
                <Detail.Metadata.TagList.Item key={l} text={l} />
              ))}
            </Detail.Metadata.TagList>
          )}
          {facts.assignees.length > 0 && <Detail.Metadata.Label title="Assignees" text={facts.assignees.join(", ")} />}
          {check && (
            <Detail.Metadata.Label title="Checks" text={check.label} icon={{ source: check.icon, tintColor: check.color }} />
          )}
          <Detail.Metadata.Label title="Comments" text={String(facts.commentCount)} />
          {facts.createdAt && <Detail.Metadata.Label title="Created" text={fullDate(facts.createdAt)} />}
          <Detail.Metadata.Label title="Updated" text={fullDate(facts.updatedAt)} />
        </Detail.Metadata>
      }
      actions={
        <ActionPanel title={ref}>
          <ActionPanel.Section>
            <Action.OpenInBrowser url={issue.url} shortcut={SHORTCUTS.openInBrowser} />
            <Action.CopyToClipboard title="Copy URL" content={issue.url} shortcut={SECOND_ACTION} />
            <Action.CopyToClipboard title={`Copy ${ref}`} content={ref} />
            <Action
              title={subscribed ? "Unwatch Thread" : "Watch Thread"}
              icon={subscribed ? Icon.EyeDisabled : Icon.Eye}
              onAction={() => void toggleIssueSubscription(issue)}
            />
          </ActionPanel.Section>
          <ActionPanel.Section>
            <Action
              title="Refresh"
              icon={Icon.ArrowClockwise}
              shortcut={SHORTCUTS.refresh}
              onAction={() => void res.revalidate()}
            />
          </ActionPanel.Section>
        </ActionPanel>
      }
    />
  );
}
