/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  LayoutDashboard, 
  PlusCircle, 
  History, 
  PieChart as PieChartIcon, 
  Settings, 
  LogOut, 
  Wallet, 
  TrendingUp, 
  TrendingDown,
  ArrowUpRight,
  ArrowDownRight,
  ArrowDownLeft,
  Calendar,
  FileText,
  Trash2,
  Edit2,
  Download,
  Plus,
  X,
  ChevronRight,
  Banknote,
  Receipt,
  AlertTriangle,
  PiggyBank
} from 'lucide-react';
import { 
  PieChart, 
  Pie, 
  Cell, 
  ResponsiveContainer, 
  Tooltip as RechartsTooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend
} from 'recharts';
import { format, startOfMonth, endOfMonth, isWithinInterval, parseISO, subMonths } from 'date-fns';
import { motion, AnimatePresence } from 'motion/react';
import { useForm } from 'react-hook-form';
import { cn, formatCurrency } from './lib/utils';
import { Transaction, Category, Bank, Budget } from './types';

const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316'];

export default function App() {
  const [token, setToken] = useState<string | null>(localStorage.getItem('token'));
  const [activeTab, setActiveTab] = useState<'dashboard' | 'transactions' | 'budgets' | 'reports'>('dashboard');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [loading, setLoading] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(!token);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [isAddTransactionOpen, setIsAddTransactionOpen] = useState(false);
  const [defaultTransactionType, setDefaultTransactionType] = useState<'expense' | 'income'>('expense');
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [isAddBankOpen, setIsAddBankOpen] = useState(false);
  const [editingBank, setEditingBank] = useState<Bank | null>(null);
  const [isAddCategoryOpen, setIsAddCategoryOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [selectedBudgetCategory, setSelectedBudgetCategory] = useState<Category | null>(null);
  const [budgetMonth, setBudgetMonth] = useState(format(new Date(), 'yyyy-MM'));

  const fetchData = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [tRes, cRes, bRes, budRes] = await Promise.all([
        fetch('/api/transactions', { headers }),
        fetch('/api/categories', { headers }),
        fetch('/api/banks', { headers }),
        fetch('/api/budgets', { headers })
      ]);
      
      const processResponse = async (res: Response, setter: (data: any) => void) => {
        if (res.ok) {
          const contentType = res.headers.get('content-type');
          if (contentType && contentType.includes('application/json')) {
            const data = await res.json();
            if (Array.isArray(data)) setter(data);
          } else {
            const text = await res.text();
            console.error(`Expected JSON but got ${contentType}: ${text.substring(0, 100)}...`);
          }
        } else {
          console.error(`Request failed with status ${res.status}: ${res.statusText}`);
        }
      };

      await Promise.all([
        processResponse(tRes, setTransactions),
        processResponse(cRes, setCategories),
        processResponse(bRes, setBanks),
        processResponse(budRes, setBudgets)
      ]);
    } catch (err) {
      console.error('Failed to fetch data', err);
    } finally {
      setLoading(false);
    }
  };

  const handleBroughtForward = async () => {
    const lastMonth = subMonths(new Date(), 1);
    const start = startOfMonth(lastMonth);
    const end = endOfMonth(lastMonth);

    const lastMonthTransactions = transactions.filter(t => 
      isWithinInterval(parseISO(t.date), { start, end })
    );

    const income = lastMonthTransactions
      .filter(t => t.category_type === 'income')
      .reduce((sum, t) => sum + t.amount, 0);

    const expenses = lastMonthTransactions
      .filter(t => t.category_type === 'expense')
      .reduce((sum, t) => sum + t.amount, 0);

    const balance = income - expenses;

    if (balance <= 0) {
      alert('No positive balance to bring forward from last month.');
      return;
    }

    const bfCategory = categories.find(c => c.name === 'Brought Forward');
    if (!bfCategory) {
      alert('Brought Forward category not found.');
      return;
    }

    if (confirm(`Bring forward ${formatCurrency(balance)} from last month?`)) {
      const res = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}` 
        },
        body: JSON.stringify({
          category_id: bfCategory.id,
          amount: balance,
          date: format(startOfMonth(new Date()), 'yyyy-MM-dd'),
          description: `Brought forward from ${format(lastMonth, 'MMMM yyyy')}`,
          bank_id: null
        })
      });

      if (res.ok) {
        fetchData();
      }
    }
  };

  useEffect(() => {
    if (token) fetchData();
  }, [token]);

  const handleLogout = () => {
    localStorage.removeItem('token');
    setToken(null);
    setIsAuthModalOpen(true);
  };

  const stats = useMemo(() => {
    const now = new Date();
    const start = startOfMonth(now);
    const end = endOfMonth(now);

    const currentMonthTransactions = transactions.filter(t => 
      isWithinInterval(parseISO(t.date), { start, end })
    );

    const income = currentMonthTransactions
      .filter(t => t.category_type === 'income')
      .reduce((sum, t) => sum + t.amount, 0);

    const expenses = currentMonthTransactions
      .filter(t => t.category_type === 'expense')
      .reduce((sum, t) => sum + t.amount, 0);

    const availableBalance = banks.reduce((sum, b) => sum + b.balance, 0);

    const savingsOnly = currentMonthTransactions
      .filter(t => t.category_name.toLowerCase().includes('savings'))
      .reduce((sum, t) => sum + t.amount, 0);

    return {
      income,
      expenses,
      netBalance: income - expenses,
      savingsOnly,
      availableBalance
    };
  }, [transactions, banks]);

  const pieData = useMemo(() => {
    const now = new Date();
    const start = startOfMonth(now);
    const end = endOfMonth(now);

    const expenseMap = new Map<string, number>();
    transactions
      .filter(t => t.category_type === 'expense' && isWithinInterval(parseISO(t.date), { start, end }))
      .forEach(t => {
        expenseMap.set(t.category_name, (expenseMap.get(t.category_name) || 0) + t.amount);
      });

    return Array.from(expenseMap.entries()).map(([name, value]) => ({ name, value }));
  }, [transactions]);

  const budgetVsActual = useMemo(() => {
    const now = new Date();
    const currentMonth = format(now, 'yyyy-MM');
    const start = startOfMonth(now);
    const end = endOfMonth(now);

    return budgets
      .filter(b => b.month === currentMonth)
      .map(b => {
        const actual = transactions
          .filter(t => t.category_id === b.category_id && isWithinInterval(parseISO(t.date), { start, end }))
          .reduce((sum, t) => sum + t.amount, 0);
        return {
          name: b.category_name,
          budget: b.amount,
          actual
        };
      });
  }, [budgets, transactions]);

  const exportToCSV = () => {
    const headers = ['Date', 'Category', 'Description', 'Amount', 'Type', 'Bank'];
    const rows = transactions.map(t => [
      t.date,
      t.category_name,
      t.description,
      t.amount,
      t.category_type,
      t.bank_name || 'N/A'
    ]);

    const csvContent = [headers, ...rows].map(e => e.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `transactions_${format(new Date(), 'yyyy-MM-dd')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportReportToCSV = () => {
    const now = new Date();
    const start = startOfMonth(now);
    const end = endOfMonth(now);
    const currentMonthStr = format(now, 'MMMM yyyy');

    const headers = ['Category', 'Type', 'Total Amount'];
    const rows: any[] = [];

    categories.forEach(c => {
      const total = transactions
        .filter(t => t.category_id === c.id && isWithinInterval(parseISO(t.date), { start, end }))
        .reduce((sum, t) => sum + t.amount, 0);
      
      if (total > 0) {
        rows.push([c.name, c.type, total]);
      }
    });

    // Add summary rows
    rows.push([]);
    rows.push(['Total Income', '', stats.income]);
    rows.push(['Total Expenses', '', stats.expenses]);
    rows.push(['Net Balance', '', stats.netBalance]);
    rows.push(['Monthly Savings (Allocated)', '', stats.savingsOnly]);

    const csvContent = [
      [`Income vs Expense Report - ${currentMonthStr}`],
      [],
      headers,
      ...rows
    ].map(e => e.join(',')).join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `financial_report_${format(now, 'yyyy-MM')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (!token) {
    return <AuthModal mode={authMode} setMode={setAuthMode} setToken={setToken} />;
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#1A1A1A] font-sans">
      {/* Sidebar / Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-gray-200 md:top-0 md:bottom-auto md:left-0 md:w-64 md:h-full md:border-r md:border-t-0">
        <div className="flex flex-col h-full">
          <div className="hidden p-6 md:block">
            <h1 className="text-2xl font-bold tracking-tight text-emerald-600">FinTrack Pro</h1>
          </div>
          
          <div className="flex justify-around flex-1 p-2 md:flex-col md:justify-start md:space-y-1 md:p-4">
            <NavItem 
              active={activeTab === 'dashboard'} 
              onClick={() => setActiveTab('dashboard')}
              icon={<LayoutDashboard size={20} />}
              label="Dashboard"
            />
            <NavItem 
              active={activeTab === 'transactions'} 
              onClick={() => setActiveTab('transactions')}
              icon={<History size={20} />}
              label="Transactions"
            />
            <NavItem 
              active={activeTab === 'budgets'} 
              onClick={() => setActiveTab('budgets')}
              icon={<TrendingUp size={20} />}
              label="Budgets"
            />
            <NavItem 
              active={activeTab === 'reports'} 
              onClick={() => setActiveTab('reports')}
              icon={<FileText size={20} />}
              label="Reports"
            />
          </div>

          <div className="hidden p-4 mt-auto border-t border-gray-100 md:block">
            <button 
              onClick={handleLogout}
              className="flex items-center w-full p-3 space-x-3 text-gray-600 transition-colors rounded-xl hover:bg-red-50 hover:text-red-600"
            >
              <LogOut size={20} />
              <span className="font-medium">Sign Out</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="pb-24 md:pl-64 md:pb-0">
        <header className="sticky top-0 z-40 flex items-center justify-between p-4 bg-white/80 backdrop-blur-md border-b border-gray-100 md:p-6">
          <div>
            <h2 className="text-xl font-semibold capitalize md:text-2xl">{activeTab}</h2>
            <p className="text-sm text-gray-500">{format(new Date(), 'EEEE, MMMM do')}</p>
          </div>
          <div className="flex space-x-2">
            <button 
              onClick={handleBroughtForward}
              className="flex items-center px-4 py-2 space-x-2 text-emerald-600 bg-emerald-50 border border-emerald-100 rounded-xl hover:bg-emerald-100 transition-all shadow-sm active:scale-95"
            >
              <ArrowUpRight size={18} />
              <span className="hidden sm:inline font-medium">Bring Forward</span>
            </button>
            <button 
              onClick={() => {
                setSelectedBudgetCategory(null);
                setIsBudgetModalOpen(true);
              }}
              className="flex items-center px-4 py-2 space-x-2 text-emerald-600 bg-emerald-50 border border-emerald-100 rounded-xl hover:bg-emerald-100 transition-all shadow-sm active:scale-95"
            >
              <PieChartIcon size={18} />
              <span className="hidden sm:inline font-medium">Budget Entry</span>
            </button>
            <button 
              onClick={() => {
                setDefaultTransactionType('expense');
                setIsAddTransactionOpen(true);
              }}
              className="flex items-center px-4 py-2 space-x-2 text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 transition-all shadow-sm active:scale-95"
            >
              <Plus size={18} />
              <span className="hidden sm:inline font-medium">Add Entry</span>
            </button>
          </div>
        </header>

        <div className="p-4 space-y-6 md:p-8 max-w-7xl mx-auto">
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              {/* Stats Grid */}
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-5">
                <StatCard 
                  label="Total Income" 
                  value={stats.income} 
                  icon={<ArrowUpRight className="text-emerald-600" />} 
                  trend="+12%"
                  color="emerald"
                />
                <StatCard 
                  label="Total Expenses" 
                  value={stats.expenses} 
                  icon={<ArrowDownLeft className="text-red-600" />} 
                  trend="-5%"
                  color="red"
                />
                <StatCard 
                  label="Net Balance" 
                  value={stats.netBalance} 
                  icon={<TrendingUp className={stats.netBalance >= 0 ? "text-emerald-600" : "text-red-600"} />} 
                  trend={stats.netBalance >= 0 ? "Positive" : "Negative"}
                  color={stats.netBalance >= 0 ? "emerald" : "red"}
                />
                <StatCard 
                  label="Monthly Savings" 
                  value={stats.savingsOnly} 
                  icon={<PiggyBank className="text-blue-600" />} 
                  trend="Target"
                  color="blue"
                />
                <StatCard 
                  label="Available Balance" 
                  value={stats.availableBalance} 
                  icon={<Wallet className="text-amber-600" />} 
                  trend="Stable"
                  color="amber"
                />
              </div>

              {/* Banks Section */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <div className="lg:col-span-2 space-y-6">
                  <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                    <div className="flex items-center justify-between mb-6">
                      <h3 className="text-lg font-semibold">Bank Accounts</h3>
                      <button 
                        onClick={() => setIsAddBankOpen(true)}
                        className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                      >
                        <Plus size={20} />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {banks.map(bank => (
                        <div key={bank.id} className="p-4 bg-gray-50 rounded-xl border border-gray-100 hover:border-emerald-200 transition-all group relative">
                          <div className="flex items-center justify-between mb-2">
                            <Banknote size={20} className="text-gray-400 group-hover:text-emerald-500 transition-colors" />
                            <div className="flex space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingBank(bank);
                                }}
                                className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                              >
                                <Edit2 size={14} />
                              </button>
                              <button 
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  if (confirm(`Delete ${bank.name}?`)) {
                                    const res = await fetch(`/api/banks/${bank.id}`, {
                                      method: 'DELETE',
                                      headers: { Authorization: `Bearer ${token}` }
                                    });
                                    if (res.ok) fetchData();
                                    else {
                                      const data = await res.json();
                                      alert(data.error || 'Failed to delete bank');
                                    }
                                  }
                                }}
                                className="p-1 text-red-600 hover:bg-red-50 rounded"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                          <span className="text-xs font-medium text-gray-400 uppercase tracking-wider block mb-1">{bank.name}</span>
                          <p className="text-lg font-bold">{formatCurrency(bank.balance)}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                    <h3 className="text-lg font-semibold mb-6">Budget vs Actual</h3>
                    <div className="h-[300px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={budgetVsActual}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                          <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 12}} />
                          <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12}} />
                          <RechartsTooltip 
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                          />
                          <Legend iconType="circle" />
                          <Bar dataKey="budget" fill="#E2E8F0" radius={[4, 4, 0, 0]} name="Budget" />
                          <Bar dataKey="actual" fill="#10b981" radius={[4, 4, 0, 0]} name="Actual" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                <div className="space-y-6">
                  <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                    <h3 className="text-lg font-semibold mb-6">Expenses by Category</h3>
                    <div className="h-[250px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={pieData}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={80}
                            paddingAngle={5}
                            dataKey="value"
                          >
                            {pieData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <RechartsTooltip 
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="mt-4 space-y-2">
                      {pieData.slice(0, 4).map((item, index) => (
                        <div key={item.name} className="flex items-center justify-between text-sm">
                          <div className="flex items-center space-x-2">
                            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                            <span className="text-gray-600">{item.name}</span>
                          </div>
                          <span className="font-medium">{formatCurrency(item.value)}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-semibold">Recent Activity</h3>
                      <button onClick={() => setActiveTab('transactions')} className="text-sm text-emerald-600 font-medium hover:underline">View All</button>
                    </div>
                    <div className="space-y-4">
                      {transactions.slice(0, 5).map(t => (
                        <div key={t.id} className="flex items-center justify-between p-2 hover:bg-gray-50 rounded-lg transition-colors">
                          <div className="flex items-center space-x-3">
                            <div className={cn(
                              "p-2 rounded-lg",
                              t.category_type === 'income' ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600"
                            )}>
                              {t.category_type === 'income' ? <Plus size={16} /> : <TrendingDown size={16} />}
                            </div>
                            <div>
                              <p className="text-sm font-medium">{t.description || t.category_name}</p>
                              <p className="text-xs text-gray-400">{format(parseISO(t.date), 'MMM d, yyyy')}</p>
                            </div>
                          </div>
                          <p className={cn(
                            "text-sm font-bold",
                            t.category_type === 'income' ? "text-emerald-600" : "text-red-600"
                          )}>
                            {t.category_type === 'income' ? '+' : '-'}{formatCurrency(t.amount)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'transactions' && (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <h3 className="text-lg font-semibold">Transaction History</h3>
                <div className="flex space-x-2">
                  <button 
                    onClick={exportToCSV}
                    className="flex items-center px-4 py-2 space-x-2 text-gray-600 bg-gray-50 border border-gray-200 rounded-xl hover:bg-gray-100 transition-all"
                  >
                    <Download size={18} />
                    <span className="font-medium">Export CSV</span>
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-gray-50/50">
                      <th className="p-4 text-xs font-semibold text-gray-400 uppercase tracking-wider">Date</th>
                      <th className="p-4 text-xs font-semibold text-gray-400 uppercase tracking-wider">Category</th>
                      <th className="p-4 text-xs font-semibold text-gray-400 uppercase tracking-wider">Description</th>
                      <th className="p-4 text-xs font-semibold text-gray-400 uppercase tracking-wider">Bank</th>
                      <th className="p-4 text-xs font-semibold text-gray-400 uppercase tracking-wider">Amount</th>
                      <th className="p-4 text-xs font-semibold text-gray-400 uppercase tracking-wider text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {transactions.map(t => (
                      <tr key={t.id} className="hover:bg-gray-50/50 transition-colors">
                        <td className="p-4 text-sm text-gray-600">{format(parseISO(t.date), 'MMM d, yyyy')}</td>
                        <td className="p-4">
                          <span className={cn(
                            "px-2 py-1 text-xs font-medium rounded-full",
                            t.category_type === 'income' ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600"
                          )}>
                            {t.category_name}
                          </span>
                        </td>
                        <td className="p-4 text-sm font-medium">{t.description || '-'}</td>
                        <td className="p-4 text-sm text-gray-500">{t.bank_name || 'Cash'}</td>
                        <td className={cn(
                          "p-4 text-sm font-bold",
                          t.category_type === 'income' ? "text-emerald-600" : "text-red-600"
                        )}>
                          {t.category_type === 'income' ? '+' : '-'}{formatCurrency(t.amount)}
                        </td>
                        <td className="p-4 text-right">
                          <div className="flex items-center justify-end space-x-2">
                            {t.receipt_path && (
                              <a 
                                href={t.receipt_path} 
                                target="_blank" 
                                rel="noreferrer"
                                className="p-2 text-gray-400 hover:text-emerald-600 transition-colors"
                              >
                                <Receipt size={18} />
                              </a>
                            )}
                            <button 
                              onClick={() => setEditingTransaction(t)}
                              className="p-2 text-gray-400 hover:text-blue-600 transition-colors"
                            >
                              <Edit2 size={18} />
                            </button>
                            <button 
                              onClick={async () => {
                                if (confirm('Delete this transaction?')) {
                                  await fetch(`/api/transactions/${t.id}`, {
                                    method: 'DELETE',
                                    headers: { Authorization: `Bearer ${token}` }
                                  });
                                  fetchData();
                                }
                              }}
                              className="p-2 text-gray-400 hover:text-red-600 transition-colors"
                            >
                              <Trash2 size={18} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'budgets' && (
            <div className="space-y-6">
              {/* Budget Summary Section */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {(() => {
                  const monthBudgets = budgets.filter(b => b.month === budgetMonth);
                  const totalBudgeted = monthBudgets.reduce((sum, b) => sum + b.amount, 0);
                  const totalSpent = transactions
                    .filter(t => t.category_type === 'expense' && format(parseISO(t.date), 'yyyy-MM') === budgetMonth)
                    .reduce((sum, t) => sum + t.amount, 0);
                  const remaining = totalBudgeted - totalSpent;
                  const totalPercentage = totalBudgeted > 0 ? Math.min((totalSpent / totalBudgeted) * 100, 100) : 0;

                  return (
                    <>
                      <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                        <p className="text-sm font-medium text-gray-500 mb-1">Total Budgeted</p>
                        <p className="text-2xl font-bold text-gray-900">{formatCurrency(totalBudgeted)}</p>
                      </div>
                      <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                        <p className="text-sm font-medium text-gray-500 mb-1">Total Spent</p>
                        <p className="text-2xl font-bold text-red-600">{formatCurrency(totalSpent)}</p>
                      </div>
                      <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                        <p className="text-sm font-medium text-gray-500 mb-1">Remaining</p>
                        <p className={cn(
                          "text-2xl font-bold",
                          remaining >= 0 ? "text-emerald-600" : "text-red-600"
                        )}>
                          {formatCurrency(remaining)}
                        </p>
                      </div>
                    </>
                  );
                })()}
              </div>

              <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                  <h3 className="text-lg font-semibold">Category Budgets</h3>
                  <div className="flex items-center space-x-2">
                    <input 
                      type="month" 
                      value={budgetMonth}
                      onChange={(e) => setBudgetMonth(e.target.value)}
                      className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none text-sm font-medium"
                    />
                    <button 
                      onClick={() => setIsAddCategoryOpen(true)}
                      className="flex items-center px-4 py-2 space-x-2 text-emerald-600 bg-emerald-50 rounded-xl hover:bg-emerald-100 transition-all"
                    >
                      <Plus size={18} />
                      <span className="font-medium">New Category</span>
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {categories.filter(c => c.type === 'expense').map(category => {
                    const budget = budgets.find(b => b.category_id === category.id && b.month === budgetMonth);
                    const actual = transactions
                      .filter(t => t.category_id === category.id && format(parseISO(t.date), 'yyyy-MM') === budgetMonth)
                      .reduce((sum, t) => sum + t.amount, 0);
                    const percentage = budget ? Math.min((actual / budget.amount) * 100, 100) : 0;
                    const remaining = budget ? budget.amount - actual : 0;

                    return (
                      <div key={category.id} className="p-6 bg-gray-50 rounded-2xl border border-gray-100 hover:border-emerald-200 transition-all group">
                        <div className="flex items-center justify-between mb-4">
                          <div className="flex items-center space-x-2">
                            <h4 className="font-semibold text-gray-900">{category.name}</h4>
                            <div className="flex space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button 
                                onClick={() => setEditingCategory(category)}
                                className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                              >
                                <Edit2 size={12} />
                              </button>
                              <button 
                                onClick={async () => {
                                  if (confirm(`Delete ${category.name}?`)) {
                                    const res = await fetch(`/api/categories/${category.id}`, {
                                      method: 'DELETE',
                                      headers: { Authorization: `Bearer ${token}` }
                                    });
                                    if (res.ok) fetchData();
                                    else {
                                      const data = await res.json();
                                      alert(data.error || 'Failed to delete category');
                                    }
                                  }
                                }}
                                className="p-1 text-red-600 hover:bg-red-50 rounded"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                          <button 
                            onClick={() => {
                              setSelectedBudgetCategory(category);
                              setIsBudgetModalOpen(true);
                            }}
                            className="text-xs text-emerald-600 font-medium hover:underline opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            {budget ? 'Edit Budget' : 'Set Budget'}
                          </button>
                        </div>
                        <div className="space-y-3">
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-gray-500">Spent: <span className="font-semibold text-gray-900">{formatCurrency(actual)}</span></span>
                            <span className="text-gray-500">Budget: <span className="font-semibold text-gray-900">{budget ? formatCurrency(budget.amount) : 'N/A'}</span></span>
                          </div>
                          
                          <div className="relative w-full h-3 bg-gray-200 rounded-full overflow-hidden shadow-inner">
                            <motion.div 
                              initial={{ width: 0 }}
                              animate={{ width: `${percentage}%` }}
                              className={cn(
                                "h-full transition-all duration-700 ease-out relative",
                                percentage > 90 ? "bg-red-500" : percentage > 70 ? "bg-amber-500" : "bg-emerald-500"
                              )}
                            >
                              {percentage > 15 && (
                                <div className="absolute inset-0 bg-white/20 animate-pulse" />
                              )}
                            </motion.div>
                          </div>

                          <div className="flex justify-between items-center">
                            <div className="flex flex-col">
                              <p className="text-[10px] text-gray-400 uppercase tracking-wider font-bold">{Math.round(percentage)}% used</p>
                              {budget && (
                                <p className={cn(
                                  "text-[10px] font-medium",
                                  remaining >= 0 ? "text-emerald-600" : "text-red-500"
                                )}>
                                  {remaining >= 0 ? `${formatCurrency(remaining)} left` : `${formatCurrency(Math.abs(remaining))} over`}
                                </p>
                              )}
                            </div>
                            {budget && actual > budget.amount && (
                              <div className="flex items-center space-x-1 bg-red-50 px-2 py-0.5 rounded-full border border-red-100">
                                <AlertTriangle size={10} className="text-red-500" />
                                <span className="text-[10px] font-bold text-red-500 uppercase">Limit Exceeded</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'reports' && (
            <div className="space-y-6">
              {/* Summary Cards */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-medium text-gray-500">Total Income</p>
                    <div className="p-2 bg-emerald-50 rounded-lg text-emerald-600">
                      <ArrowUpRight size={16} />
                    </div>
                  </div>
                  <p className="text-2xl font-bold text-emerald-600">{formatCurrency(stats.income)}</p>
                  <p className="text-xs text-gray-400 mt-1">For {format(new Date(), 'MMMM yyyy')}</p>
                </div>
                <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-medium text-gray-500">Total Expenses</p>
                    <div className="p-2 bg-red-50 rounded-lg text-red-600">
                      <ArrowDownRight size={16} />
                    </div>
                  </div>
                  <p className="text-2xl font-bold text-red-600">{formatCurrency(stats.expenses)}</p>
                  <p className="text-xs text-gray-400 mt-1">For {format(new Date(), 'MMMM yyyy')}</p>
                </div>
                <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-medium text-gray-500">Net Balance</p>
                    <div className={cn(
                      "p-2 rounded-lg",
                      stats.netBalance >= 0 ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600"
                    )}>
                      <TrendingUp size={16} />
                    </div>
                  </div>
                  <p className={cn(
                    "text-2xl font-bold",
                    stats.netBalance >= 0 ? "text-emerald-600" : "text-red-600"
                  )}>
                    {formatCurrency(stats.netBalance)}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">Income minus Expenses</p>
                </div>
              </div>

              <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-lg font-semibold">Category Breakdown</h3>
                  <button 
                    onClick={exportReportToCSV}
                    className="flex items-center px-4 py-2 space-x-2 text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 transition-all shadow-sm active:scale-95"
                  >
                    <Download size={18} />
                    <span className="font-medium">Export CSV Report</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-4">
                    <h4 className="text-sm font-medium text-gray-400 uppercase tracking-wider">Income by Category</h4>
                    {categories.filter(c => c.type === 'income').map(c => {
                      const now = new Date();
                      const start = startOfMonth(now);
                      const end = endOfMonth(now);
                      const total = transactions
                        .filter(t => t.category_id === c.id && isWithinInterval(parseISO(t.date), { start, end }))
                        .reduce((sum, t) => sum + t.amount, 0);
                      
                      if (total === 0) return null;
                      return (
                        <div key={c.id} className="flex items-center justify-between p-3 bg-emerald-50/50 rounded-xl border border-emerald-100">
                          <span className="font-medium text-emerald-700">{c.name}</span>
                          <span className="font-bold text-emerald-700">{formatCurrency(total)}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="space-y-4">
                    <h4 className="text-sm font-medium text-gray-400 uppercase tracking-wider">Expense by Category</h4>
                    {categories.filter(c => c.type === 'expense').map(c => {
                      const now = new Date();
                      const start = startOfMonth(now);
                      const end = endOfMonth(now);
                      const total = transactions
                        .filter(t => t.category_id === c.id && isWithinInterval(parseISO(t.date), { start, end }))
                        .reduce((sum, t) => sum + t.amount, 0);
                      
                      if (total === 0) return null;
                      return (
                        <div key={c.id} className="flex items-center justify-between p-3 bg-red-50/50 rounded-xl border border-red-100">
                          <span className="font-medium text-red-700">{c.name}</span>
                          <span className="font-bold text-red-700">{formatCurrency(total)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Modals */}
      <AnimatePresence>
        {isAddTransactionOpen && (
          <TransactionModal 
            onClose={() => setIsAddTransactionOpen(false)} 
            categories={categories} 
            banks={banks} 
            token={token!} 
            onSuccess={fetchData} 
            defaultType={defaultTransactionType}
          />
        )}
        {editingTransaction && (
          <TransactionModal 
            onClose={() => setEditingTransaction(null)} 
            categories={categories} 
            banks={banks} 
            token={token!} 
            onSuccess={fetchData} 
            initialData={editingTransaction}
            defaultType={editingTransaction.category_type}
          />
        )}
        {isAddCategoryOpen && (
          <CategoryModal 
            onClose={() => setIsAddCategoryOpen(false)} 
            token={token!} 
            onSuccess={fetchData} 
          />
        )}
        {editingCategory && (
          <CategoryModal 
            onClose={() => setEditingCategory(null)} 
            token={token!} 
            onSuccess={fetchData}
            initialData={editingCategory}
          />
        )}
        {isAddBankOpen && (
          <BankModal 
            onClose={() => setIsAddBankOpen(false)} 
            token={token!} 
            onSuccess={fetchData} 
          />
        )}
        {editingBank && (
          <BankModal 
            onClose={() => setEditingBank(null)} 
            token={token!} 
            onSuccess={fetchData}
            initialData={editingBank}
          />
        )}
        {isBudgetModalOpen && (
          <BudgetModal 
            onClose={() => {
              setIsBudgetModalOpen(false);
              setSelectedBudgetCategory(null);
            }}
            category={selectedBudgetCategory || undefined}
            month={budgetMonth}
            token={token!}
            onSuccess={fetchData}
            currentBudget={selectedBudgetCategory ? budgets.find(b => b.category_id === selectedBudgetCategory.id && b.month === budgetMonth) : undefined}
            categories={categories}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function NavItem({ active, onClick, icon, label }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string }) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "flex items-center space-x-3 p-3 rounded-xl transition-all duration-200 group",
        active 
          ? "bg-emerald-50 text-emerald-600 shadow-sm" 
          : "text-gray-500 hover:bg-gray-50 hover:text-gray-900"
      )}
    >
      <div className={cn(
        "transition-transform duration-200",
        active ? "scale-110" : "group-hover:scale-110"
      )}>
        {icon}
      </div>
      <span className={cn(
        "font-medium md:block",
        active ? "opacity-100" : "opacity-70 group-hover:opacity-100"
      )}>{label}</span>
    </button>
  );
}

function StatCard({ label, value, icon, trend, color }: { label: string, value: number, icon: React.ReactNode, trend: string, color: string }) {
  const colorClasses = {
    emerald: "bg-emerald-50",
    red: "bg-red-50",
    blue: "bg-blue-50",
    amber: "bg-amber-50"
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow"
    >
      <div className="flex items-center justify-between mb-4">
        <div className={cn("p-3 rounded-xl", colorClasses[color as keyof typeof colorClasses])}>
          {icon}
        </div>
        <span className={cn(
          "text-xs font-bold px-2 py-1 rounded-full",
          trend.startsWith('+') ? "bg-emerald-50 text-emerald-600" : "bg-gray-50 text-gray-500"
        )}>
          {trend}
        </span>
      </div>
      <p className="text-sm font-medium text-gray-500 mb-1">{label}</p>
      <p className="text-2xl font-bold tracking-tight">{formatCurrency(value)}</p>
    </motion.div>
  );
}

function AuthModal({ mode, setMode, setToken }: { mode: 'login' | 'signup', setMode: (m: 'login' | 'signup') => void, setToken: (t: string) => void }) {
  const { register, handleSubmit, formState: { errors } } = useForm();
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (data: any) => {
    setError(null);
    const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/signup';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      const result = await res.json();
      if (res.ok) {
        localStorage.setItem('token', result.token);
        setToken(result.token);
      } else {
        setError(result.error);
      }
    } catch (err) {
      setError('Something went wrong');
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md bg-white p-8 rounded-3xl shadow-2xl"
      >
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-emerald-600 mb-2">FinTrack Pro</h1>
          <p className="text-gray-500">{mode === 'login' ? 'Welcome back! Please enter your details.' : 'Create an account to start tracking.'}</p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
            <input 
              {...register('email', { required: true })}
              type="email" 
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
              placeholder="name@example.com"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <input 
              {...register('password', { required: true })}
              type="password" 
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
              placeholder="••••••••"
            />
          </div>
          {error && <p className="text-sm text-red-500 text-center">{error}</p>}
          <button 
            type="submit"
            className="w-full py-3 bg-emerald-600 text-white font-bold rounded-xl hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-200 active:scale-95"
          >
            {mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button 
            onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}
            className="text-sm text-gray-500 hover:text-emerald-600 transition-colors"
          >
            {mode === 'login' ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

function TransactionModal({ onClose, categories, banks, token, onSuccess, initialData, defaultType = 'expense' }: { onClose: () => void, categories: Category[], banks: Bank[], token: string, onSuccess: () => void, initialData?: Transaction, defaultType?: 'expense' | 'income' }) {
  const [type, setType] = useState<'expense' | 'income'>(initialData ? initialData.category_type : defaultType);
  const { register, handleSubmit, setValue, watch } = useForm<any>({
    defaultValues: initialData ? {
      category_id: initialData.category_id,
      bank_id: initialData.bank_id || "",
      amount: initialData.amount,
      date: initialData.date,
      description: initialData.description
    } : {
      date: format(new Date(), 'yyyy-MM-dd')
    }
  });
  const [isUploading, setIsUploading] = useState(false);

  const filteredCategories = categories.filter(c => c.type === type);

  // Auto-select first category of type if none selected or if type changed
  useEffect(() => {
    if (!initialData && filteredCategories.length > 0) {
      setValue('category_id', filteredCategories[0].id);
    }
  }, [type, filteredCategories, setValue, initialData]);

  const onSubmit = async (data: any) => {
    setIsUploading(true);
    const formData = new FormData();
    formData.append('category_id', data.category_id);
    formData.append('bank_id', data.bank_id);
    formData.append('amount', data.amount);
    formData.append('date', data.date);
    formData.append('description', data.description);
    if (data.receipt[0]) formData.append('receipt', data.receipt[0]);

    try {
      const url = initialData ? `/api/transactions/${initialData.id}` : '/api/transactions';
      const method = initialData ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });
      if (res.ok) {
        onSuccess();
        onClose();
      } else {
        const errorData = await res.json();
        alert(errorData.error || 'Failed to save transaction');
      }
    } catch (err) {
      console.error(err);
      alert('An unexpected error occurred');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 20 }}
        className="w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <h3 className="text-xl font-bold">{initialData ? 'Edit Transaction' : 'New Transaction'}</h3>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="px-6 pt-6">
          <div className="flex p-1 bg-gray-100 rounded-2xl">
            <button 
              onClick={() => setType('expense')}
              className={cn(
                "flex-1 py-2 text-sm font-bold rounded-xl transition-all",
                type === 'expense' ? "bg-white text-red-600 shadow-sm" : "text-gray-500 hover:text-gray-700"
              )}
            >
              Expense
            </button>
            <button 
              onClick={() => setType('income')}
              className={cn(
                "flex-1 py-2 text-sm font-bold rounded-xl transition-all",
                type === 'income' ? "bg-white text-emerald-600 shadow-sm" : "text-gray-500 hover:text-gray-700"
              )}
            >
              Income
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
              <select {...register('category_id')} className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none">
                {filteredCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
              <input {...register('date')} type="date" className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none" required />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Amount (LKR)</label>
              <input {...register('amount')} type="number" step="0.01" className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none" required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Bank Account</label>
              <select {...register('bank_id')} className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none">
                <option value="">Cash / None</option>
                {banks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <input {...register('description')} type="text" className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none" placeholder="What was this for?" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Receipt / Bill {initialData?.receipt_path && '(Already uploaded)'}</label>
            <input {...register('receipt')} type="file" accept="image/*" className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100" />
          </div>
          <button 
            type="submit" 
            disabled={isUploading}
            className="w-full py-3 bg-emerald-600 text-white font-bold rounded-xl hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 active:scale-95 disabled:opacity-50"
          >
            {isUploading ? 'Saving...' : initialData ? 'Update Transaction' : 'Add Transaction'}
          </button>
        </form>
      </motion.div>
    </div>
  );
}

function CategoryModal({ onClose, token, onSuccess, initialData }: { onClose: () => void, token: string, onSuccess: () => void, initialData?: Category }) {
  const { register, handleSubmit } = useForm({
    defaultValues: initialData ? {
      name: initialData.name,
      type: initialData.type
    } : {}
  });

  const onSubmit = async (data: any) => {
    const url = initialData ? `/api/categories/${initialData.id}` : '/api/categories';
    const method = initialData ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(data)
    });
    if (res.ok) {
      onSuccess();
      onClose();
    } else {
      const errorData = await res.json();
      alert(errorData.error || 'Failed to save category');
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="w-full max-w-sm bg-white p-6 rounded-3xl shadow-2xl">
        <h3 className="text-xl font-bold mb-4">{initialData ? 'Edit Category' : 'New Category'}</h3>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
            <input {...register('name')} type="text" className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none" required />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
            <select {...register('type')} className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none">
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
          </div>
          <div className="flex space-x-2 pt-2">
            <button type="button" onClick={onClose} className="flex-1 py-2 text-gray-500 font-medium hover:bg-gray-50 rounded-xl transition-colors">Cancel</button>
            <button type="submit" className="flex-1 py-2 bg-emerald-600 text-white font-bold rounded-xl hover:bg-emerald-700 transition-all shadow-lg active:scale-95">
              {initialData ? 'Update' : 'Create'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

function BankModal({ onClose, token, onSuccess, initialData }: { onClose: () => void, token: string, onSuccess: () => void, initialData?: Bank }) {
  const { register, handleSubmit } = useForm({
    defaultValues: initialData ? {
      name: initialData.name,
      balance: initialData.balance
    } : {
      balance: 0
    }
  });

  const onSubmit = async (data: any) => {
    const url = initialData ? `/api/banks/${initialData.id}` : '/api/banks';
    const method = initialData ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ...data, balance: parseFloat(data.balance) })
    });
    if (res.ok) {
      onSuccess();
      onClose();
    } else {
      const errorData = await res.json();
      alert(errorData.error || 'Failed to save bank');
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="w-full max-w-sm bg-white p-6 rounded-3xl shadow-2xl">
        <h3 className="text-xl font-bold mb-4">{initialData ? 'Edit Bank Account' : 'Add Bank Account'}</h3>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Bank Name</label>
            <input {...register('name')} type="text" className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none" placeholder="e.g. Commercial Bank" required />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Initial Balance</label>
            <input {...register('balance')} type="number" step="0.01" className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none" />
          </div>
          <div className="flex space-x-2 pt-2">
            <button type="button" onClick={onClose} className="flex-1 py-2 text-gray-500 font-medium hover:bg-gray-50 rounded-xl transition-colors">Cancel</button>
            <button type="submit" className="flex-1 py-2 bg-emerald-600 text-white font-bold rounded-xl hover:bg-emerald-700 transition-all shadow-lg active:scale-95">
              {initialData ? 'Update' : 'Add Bank'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

function BudgetModal({ onClose, category, month, token, onSuccess, currentBudget, categories }: { onClose: () => void, category?: Category, month: string, token: string, onSuccess: () => void, currentBudget?: Budget, categories?: Category[] }) {
  const [selectedCategoryId, setSelectedCategoryId] = useState(category?.id || (categories && categories.length > 0 ? categories[0].id : ''));
  const { register, handleSubmit, setValue } = useForm({
    defaultValues: {
      amount: currentBudget?.amount || 0,
      category_id: category?.id || ''
    }
  });

  useEffect(() => {
    if (category) {
      setValue('category_id', category.id);
    }
  }, [category, setValue]);

  const onSubmit = async (data: any) => {
    const res = await fetch('/api/budgets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        category_id: category?.id || data.category_id,
        amount: parseFloat(data.amount),
        month
      })
    });
    if (res.ok) {
      onSuccess();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="w-full max-w-sm bg-white p-6 rounded-3xl shadow-2xl">
        <h3 className="text-xl font-bold mb-1">Set Budget</h3>
        <p className="text-sm text-gray-500 mb-6">
          {category ? `${category.name} • ` : ''}
          {format(parseISO(month + '-01'), 'MMMM yyyy')}
        </p>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {!category && categories && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
              <select 
                {...register('category_id')} 
                className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none"
                required
              >
                {categories.filter(c => c.type === 'expense').map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Budget Amount (LKR)</label>
            <input {...register('amount')} type="number" step="0.01" className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none font-bold text-lg" required autoFocus />
          </div>
          <div className="flex space-x-2 pt-2">
            <button type="button" onClick={onClose} className="flex-1 py-2 text-gray-500 font-medium hover:bg-gray-50 rounded-xl transition-colors">Cancel</button>
            <button type="submit" className="flex-1 py-2 bg-emerald-600 text-white font-bold rounded-xl hover:bg-emerald-700 transition-all shadow-lg active:scale-95">Save Budget</button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
