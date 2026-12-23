export interface AuthUser {
  id: number;
  email: string;
  name: string;
  roleId: number;
  roleSlug: string;
  roleName: string;
  permissions: string[];
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
