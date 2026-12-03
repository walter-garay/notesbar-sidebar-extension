export interface NoteRow {
  id: string;
  user_id: string;
  content_html: string;
  plain_text: string;
  is_archived: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface TagRow {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
}

export interface NoteTagRow {
  note_id: string;
  tag_id: string;
}
