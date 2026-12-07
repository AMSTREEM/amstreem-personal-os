import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownRight, ArrowUpRight, Plus, ReceiptText, Trash2, Wallet } from 'lucide-react';
import { AtlasBadge, AtlasButton, AtlasCard, AtlasEmptyState, AtlasInput, AtlasProgress, AtlasSectionHeading } from '../components/ui/atlas-ui';
import { api, json } from '../lib/api';
import './finance.css';

type Transaction={id:number;type:'income'|'expense';title:string;category:string;amount_minor:number;currency:string;transaction_date:string;note:string};
const incomeCategories=['Business','Freelance','Salary','Gift','Other'];
const expenseCategories=['Education','Food','Housing','Transport','Tools & subscriptions','Personal','Business','Other'];
function todayKey(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function money(value:number,currency='NGN'){return new Intl.NumberFormat('en-NG',{style:'currency',currency,minimumFractionDigits:2,maximumFractionDigits:2}).format(value/100);}
function dateLabel(value:string){return new Intl.DateTimeFormat('en-NG',{timeZone:'Africa/Lagos',day:'numeric',month:'short',year:'numeric'}).format(new Date(value+'T12:00:00'));}

export function FinancePage(){
  const client=useQueryClient();
  const [month,setMonth]=useState(todayKey().slice(0,7));
  const [type,setType]=useState<'income'|'expense'>('expense');
  const [title,setTitle]=useState('');
  const [category,setCategory]=useState(expenseCategories[0]);
  const [amount,setAmount]=useState('');
  const [date,setDate]=useState(todayKey());
  const [note,setNote]=useState('');
  const query=useQuery({queryKey:['finance-transactions',month],queryFn:()=>api<Transaction[]>('/finance/transactions?month='+month)});
  const transactions=query.data||[];
  const income=transactions.filter(item=>item.type==='income').reduce((sum,item)=>sum+item.amount_minor,0);
  const expenses=transactions.filter(item=>item.type==='expense').reduce((sum,item)=>sum+item.amount_minor,0);
  const net=income-expenses;
  const incomeGroups=useMemo(()=>groupByCategory(transactions.filter(item=>item.type==='income')),[transactions]);
  const expenseGroups=useMemo(()=>groupByCategory(transactions.filter(item=>item.type==='expense')),[transactions]);
  const create=useMutation({mutationFn:()=>api('/finance/transactions',json('POST',{type,title:title.trim(),category,amount_minor:Math.round(Number(amount)*100),currency:'NGN',transaction_date:date,note:note.trim()})),onSuccess:()=>{setTitle('');setAmount('');setNote('');void client.invalidateQueries({queryKey:['finance-transactions',month]});}});
  const remove=useMutation({mutationFn:(id:number)=>api('/finance/transactions/'+id,json('DELETE',{})),onSuccess:()=>void client.invalidateQueries({queryKey:['finance-transactions',month]})});
  function changeType(value:'income'|'expense'){setType(value);setCategory((value==='income'?incomeCategories:expenseCategories)[0]);}
  function submit(event:FormEvent){event.preventDefault();if(title.trim()&&Number(amount)>0&&!create.isPending)create.mutate();}
  return <div className="a-finance">
    <header className="a-finance__header"><div><span className="a-finance__eyebrow"><Wallet size={14}/> FINANCE / CASH FLOW</span><h1>Know where your money <em>is going.</em></h1><p>A simple record of what comes in, what goes out and what remains. No complicated accounting setup.</p></div><label className="a-finance__month">MONTH<input type="month" value={month} onChange={event=>setMonth(event.target.value)}/></label></header>
    {query.isError&&<div className="a-finance__error" role="alert">Your finance records could not be loaded. Refresh to try again.</div>}
    <section className="a-finance__summary" aria-label="Monthly cash flow">
      <div><span>INCOME</span><strong>{query.isLoading?'—':money(income)}</strong><small><ArrowDownRight size={12}/> Money received</small></div>
      <div><span>EXPENSES</span><strong>{query.isLoading?'—':money(expenses)}</strong><small><ArrowUpRight size={12}/> Money spent</small></div>
      <div><span>NET CASH FLOW</span><strong className={net<0?'is-negative':'is-positive'}>{query.isLoading?'—':money(net)}</strong><small>{net<0?'More spent than received':'Income minus expenses'}</small></div>
    </section>
    <div className="a-finance__grid">
      <AtlasCard padding="lg"><AtlasSectionHeading eyebrow="TRANSACTION REGISTER" title="Record a transaction" description="Add income or an expense. Every entry is saved to your private workspace."/>
        <div className="a-finance__type-switch"><button type="button" className={type==='expense'?'is-active':''} onClick={()=>changeType('expense')}>Expense</button><button type="button" className={type==='income'?'is-active':''} onClick={()=>changeType('income')}>Income</button></div>
        <form className="a-finance__form" onSubmit={submit}>
          <AtlasInput label="Description" value={title} onChange={event=>setTitle(event.target.value)} placeholder={type==='income'?'e.g. Freelance payment':'e.g. Course materials'} maxLength={180} required/>
          <div className="a-finance__form-row"><AtlasInput label="Amount (₦)" type="number" min="0.01" step="0.01" inputMode="decimal" value={amount} onChange={event=>setAmount(event.target.value)} placeholder="0.00" required/><label className="a-finance__field">Category<select value={category} onChange={event=>setCategory(event.target.value)}>{(type==='income'?incomeCategories:expenseCategories).map(value=><option key={value}>{value}</option>)}</select></label></div>
          <AtlasInput label="Date" type="date" value={date} onChange={event=>setDate(event.target.value)} required/>
          <label className="a-finance__field">Note <textarea value={note} onChange={event=>setNote(event.target.value)} placeholder="Optional details…" maxLength={3000}/></label>
          <AtlasButton type="submit" disabled={!title.trim()||!amount||Number(amount)<=0||create.isPending} loading={create.isPending} leading={<Plus size={14}/>}>Save transaction</AtlasButton>
        </form>
        {create.isError&&<p className="a-finance__error" role="alert">{create.error.message}</p>}
      </AtlasCard>
      <div className="a-finance__breakdowns">
        <AtlasCard padding="lg"><AtlasSectionHeading eyebrow="MONEY IN" title="Income by category"/><CategoryBreakdown groups={incomeGroups} empty="No income recorded for this month."/></AtlasCard>
        <AtlasCard padding="lg"><AtlasSectionHeading eyebrow="MONEY OUT" title="Expenses by category"/><CategoryBreakdown groups={expenseGroups} empty="No expenses recorded for this month."/></AtlasCard>
      </div>
    </div>
    <AtlasCard padding="lg"><AtlasSectionHeading eyebrow="MONTHLY LEDGER" title="Transactions" description={transactions.length+' records in '+month}/>
      {query.isLoading?<div className="a-finance__loading"><i/><i/><i/></div>:transactions.length?<div className="a-finance__table-wrap"><table className="a-finance__table"><thead><tr><th>Description</th><th>Category</th><th>Date</th><th>Type</th><th>Amount</th><th></th></tr></thead><tbody>{transactions.map(item=><tr key={item.id}><td><strong>{item.title}</strong>{item.note&&<small>{item.note}</small>}</td><td>{item.category}</td><td>{dateLabel(item.transaction_date)}</td><td><AtlasBadge tone={item.type==='income'?'success':'neutral'}>{item.type}</AtlasBadge></td><td className={item.type==='income'?'is-positive':'is-negative'}>{item.type==='income'?'+':'−'}{money(item.amount_minor,item.currency)}</td><td><button className="a-finance__delete" type="button" onClick={()=>{if(window.confirm('Delete this transaction?'))remove.mutate(item.id);}} disabled={remove.isPending} aria-label={'Delete '+item.title}><Trash2 size={14}/></button></td></tr>)}</tbody></table></div>:<AtlasEmptyState title="No transactions this month." description="Add your first income or expense to start a clear record." icon={<ReceiptText size={20}/>}/>}
      {remove.isError&&<p className="a-finance__error" role="alert">{remove.error.message}</p>}
    </AtlasCard>
    <footer className="a-finance__note">This is a personal cash-flow record, not a bank connection. Keep receipts and official records for important financial decisions.</footer>
  </div>;
}

function groupByCategory(items:Transaction[]){
  const totals=new Map<string,number>();
  for(const item of items)totals.set(item.category,(totals.get(item.category)||0)+item.amount_minor);
  return [...totals.entries()].map(([category,total])=>({category,total})).sort((a,b)=>b.total-a.total);
}
function CategoryBreakdown({groups,empty}:{groups:{category:string;total:number}[];empty:string}){
  const maximum=Math.max(1,...groups.map(group=>group.total));
  if(!groups.length)return <p className="a-finance__empty">{empty}</p>;
  return <div className="a-finance__categories">{groups.map(group=><div key={group.category}><span><strong>{group.category}</strong><small>{money(group.total)}</small></span><AtlasProgress value={group.total/maximum*100}/></div>)}</div>;
}
