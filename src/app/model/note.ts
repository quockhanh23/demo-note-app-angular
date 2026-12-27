export interface ChecklistItem {
  id?: number;
  content: string;
  done: boolean;
}

export type RepeatRule = 'DAILY' | 'WEEKLY' | 'MONTHLY';

export interface NoteRequest {
  name: string | null;
  content: string | null;
  type: string | null;
  color: string | null;
  endDate: string | null;
  /** Nhắc trước hạn chót bao nhiêu phút, null là không nhắc. */
  remindBefore: number | null;
  repeatRule: RepeatRule | null;
  pinned: boolean;
  tags: string[];
  checklist: ChecklistItem[];
}

export interface Note extends NoteRequest {
  id: number;
  /** Tăng sau mỗi lần nội dung thay đổi. */
  revision: number;
  createAt: string;
  editAt: string | null;
  deleteAt: string | null;
  completedAt: string | null;
  /** Thời điểm sẽ nhắc, null khi không cần nhắc hoặc đã nhắc xong. */
  remindAt: string | null;
  deleted: boolean;
  archived: boolean;
  completed: boolean;
}

export type NotePatch = Partial<Pick<Note, 'pinned' | 'archived' | 'completed'>> & { color?: string, endDate?: string };

export type BulkAction = 'ARCHIVE' | 'UNARCHIVE' | 'TRASH' | 'RESTORE' | 'DELETE' | 'ADD_TAGS';

export type NoteView = 'ACTIVE' | 'ARCHIVED' | 'TRASH';
export type NoteSort = 'MANUAL' | 'NEWEST' | 'OLDEST' | 'NAME';

export interface NoteFilter {
  view: NoteView;
  keyword: string;
  type: string;
  tag: string;
  due: '' | 'OVERDUE' | 'UPCOMING';
  completed: '' | 'true' | 'false';
  sort: NoteSort;
}

export interface NotePage {
  content: Note[];
  number: number;
  totalPages: number;
  totalElements: number;
}

export interface NameCount {
  name: string;
  count: number;
}

export interface NoteStats {
  active: number;
  archived: number;
  trash: number;
  pinned: number;
  completed: number;
  overdue: number;
  upcoming: number;
  checklistTotal: number;
  checklistDone: number;
  types: NameCount[];
  tags: NameCount[];
}

export const REMIND_OPTIONS = [
  {name: 'Đúng giờ', value: 0},
  {name: 'Trước 10 phút', value: 10},
  {name: 'Trước 1 giờ', value: 60},
  {name: 'Trước 1 ngày', value: 1440},
];

export const SNOOZE_OPTIONS = [
  {name: '10 phút', until: () => new Date(Date.now() + 10 * 60000)},
  {name: '1 giờ', until: () => new Date(Date.now() + 60 * 60000)},
  {name: '9 giờ sáng mai', until: () => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9);
  }},
];

export const REPEAT_OPTIONS: { name: string, value: RepeatRule }[] = [
  {name: 'Hằng ngày', value: 'DAILY'},
  {name: 'Hằng tuần', value: 'WEEKLY'},
  {name: 'Hằng tháng', value: 'MONTHLY'},
];

export const NOTE_COLORS = [
  {name: 'Vàng', value: '#fff3bf'},
  {name: 'Xanh lá', value: '#d3f9d8'},
  {name: 'Xanh dương', value: '#d0ebff'},
  {name: 'Tím', value: '#e5dbff'},
  {name: 'Hồng', value: '#ffdeeb'},
  {name: 'Cam', value: '#ffe8cc'},
];
