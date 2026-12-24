export type ThemeMode = 'light' | 'dark' | 'system';
export type EditorModePref = 'source' | 'split' | 'read';
export type PageKind = 'folder' | 'page';
export type SortKey = 'modified' | 'name' | 'created';
export type ViewMode = 'list' | 'grid';
export type EditorMode = 'source' | 'split' | 'read';
export type AvatarSize = 'xs' | 'sm' | 'md' | 'xl';
export type AvatarVariant = 'primary' | 'container' | 'secondary';
export type Person = { username: string; avatar_url: string | null } | null;
export type Visibility = 'shared' | 'private';
export type FormatAction =
  | 'bold'
  | 'italic'
  | 'strike'
  | 'code'
  | 'link'
  | 'paragraph'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'ul'
  | 'ol'
  | 'task'
  | 'quote'
  | 'codeblock'
  | 'table';

export interface Profile {
  id: string;
  username: string;
  email: string | null;
  avatar_url: string | null;
  default_editor_mode: EditorModePref;
}

export interface PageRow {
  id: string;
  parent_id: string | null;
  kind: PageKind;
  title: string;
  allow_edit: boolean;
  visibility: Visibility;
  author_id: string;
  authorName: string;
  authorAvatar: string | null;
  created_at: string;
  updated_at: string;
}

export interface Page extends PageRow {
  body: string;
  editorName: string | null;
}

export interface Revision {
  id: string;
  title: string;
  body: string;
  created_at: string;
  editorName: string;
}

export interface RawRow {
  id: string;
  parent_id: string | null;
  kind: PageKind;
  title: string;
  allow_edit: boolean;
  author_id: string;
  visibility: Visibility;
  created_at: string;
  updated_at: string;
  author: { username: string, avatar_url: string | null } | null;
}

export interface RawPage extends RawRow {
  body: string;
  visibility: Visibility;
  editor: { username: string } | null;
}

export interface RawRevision {
  id: string;
  title: string;
  body: string;
  created_at: string;
  editor: { username: string } | null;
}

export interface ListRow {
  row: PageRow;
  depth: number;
  childCount: number;
  path: string;
}

export interface FolderOption {
  id: string | null;
  label: string;
}

export interface ModeOption {
  value: EditorMode;
  label: string;
  icon: string;
}

export interface Block {
  kind: 'add' | 'del' | 'same' | 'gap';
  text: string;
}

export interface ToolbarButton {
  action: FormatAction | 'link' | 'pagelink';
  label: string;
  icon: string;
}

export interface Edit {
  from: number;
  to: number;
  insert: string;
  selStart: number;
  selEnd: number;
}

export interface HeadingOption {
  action: FormatAction;
  label: string;
  hint: string;
}

export interface LinkResult {
  text: string;
  url: string;
}

export interface Workspace {
  name: string;
  description: string;
  owner_id: string;
  allow_member_edit: boolean;
}

export interface Member {
  id: string;
  username: string;
  email: string | null;
  avatar_url: string | null;
}

export interface ThemeOption {
  value: ThemeMode;
  label: string;
  icon: string;
}

export interface HomePage {
  id: string;
  title: string;
  folder: string | null;
  at: string;
  snippet: string;
}

export interface RecentEdit {
  id: string;
  title: string;
  editorName: string;
  editorAvatar: string | null;
  at: string;
}

export interface ActivityItem {
  id: string;
  actorName: string;
  actorAvatar: string | null;
  pageId: string;
  pageTitle: string;
  verb: 'created' | 'updated';
  at: string;
}

export interface QuickNote {
  id: string;
  title: string;
  at: string;
}

export interface RawPageRef {
  id: string;
  title: string;
  body?: string;
  updated_at?: string;
  created_at?: string;
  parent: { title: string } | null;
}

export interface AppNotification {
  id: string;
  page_id: string;
  revision_id: string;
  read: boolean;
  created_at: string;
  actorName: string;
  pageTitle: string;
}

export interface RawNotification {
  id: string;
  page_id: string;
  revision_id: string;
  read: boolean;
  created_at: string;
  actor: { username: string } | null;
  page: { title: string } | null;
}

/** One link written in a page: [[target_text]] in `source_id`, pointing at `target_id`. */
export interface PageLinkEdge {
  id: string;
  source_id: string;
  /** Null while no page has that name yet. */
  target_id: string | null;
  target_text: string;
}

/** A page that links to the page you are reading. */
export interface Backlink {
  pageId: string;
  title: string;
  /** Name of the folder it sits in, or null at the top level. */
  folder: string | null;
  updated_at: string;
}
