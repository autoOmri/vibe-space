export interface DbUser {
  id: string;
  email: string;
  password_hash: string;
  name: string | null;
  created_at: string;
}

export interface DbSpaceProfile {
  id: string;
  user_id: string;
  space_name: string;
  slug: string;
  display_name: string | null;
  company_role: string | null;
  bio: string | null;
  color_primary: string;
  color_secondary: string;
  color_accent: string;
  created_at: string;
  updated_at: string;
}

export interface DbFile {
  id: string;
  owner_id: string;
  file_name: string;
  folder: string | null;
  uploaded_at: string;
}

export interface DbPublish {
  id: string;
  owner_id: string;
  user_slug: string;
  folder: string | null;
  folder_key: string;
  password_hash: string | null;
  group_id: string | null;
  published_at: string;
}

export interface DbGroup {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  invite_code: string;
  created_at: string;
}

export interface DbGroupMember {
  group_id: string;
  user_id: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}
