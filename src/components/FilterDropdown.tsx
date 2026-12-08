// The search-bar dropdown of a filtered list (SPEC, "Filters"). Controlled (`value` + `onChange`) from the
// in-memory choice in `useSessionFilter` (this run only), the same in Raycast and Tinycast; no `storeValue`, no shortcut.

import { List } from "@raycast/api";
import type { FilterConfig } from "../lib/filters";

export function FilterDropdown<T extends string>({
  config,
  value,
  titles,
  tooltip,
  onChange,
}: {
  config: FilterConfig<T>;
  value: T;
  titles: Record<T, string>;
  tooltip: string;
  onChange: (value: string) => void;
}) {
  return (
    <List.Dropdown id={config.id} tooltip={tooltip} value={value} onChange={onChange}>
      {config.values.map((v) => (
        <List.Dropdown.Item key={v} value={v} title={titles[v]} />
      ))}
    </List.Dropdown>
  );
}
