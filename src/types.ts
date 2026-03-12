export interface User {
  id: number;
  email: string;
}

export interface Category {
  id: number;
  name: string;
  type: 'income' | 'expense';
}

export interface Bank {
  id: number;
  name: string;
  balance: number;
}

export interface Transaction {
  id: number;
  category_id: number;
  category_name: string;
  category_type: 'income' | 'expense';
  bank_id: number | null;
  bank_name: string | null;
  amount: number;
  date: string;
  description: string;
  receipt_path: string | null;
}

export interface Budget {
  id: number;
  category_id: number;
  category_name: string;
  amount: number;
  month: string;
}
