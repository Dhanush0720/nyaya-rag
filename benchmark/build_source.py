"""Writes benchmark/data/en.json: five made-up contracts, eight clauses each.

Every clause has one question whose answer contains a number ("key"), so answers can be
checked automatically in any language. Each contract also has one question it cannot answer.
"""
import json
from pathlib import Path

DOCS = [
 ("rental", "Rental Agreement", "This agreement is made at Hyderabad between Ramesh (landlord) and Lakshmi (tenant).", [
  ("The tenant shall pay rent of Rs. 15000 every month.", "How much is the monthly rent?", ["15000"]),
  ("The rent shall be paid on or before the 5th day of each month.", "By which day of the month must the rent be paid?", ["5"]),
  ("The tenant shall pay a security deposit of Rs. 45000 before moving in.", "How much is the security deposit?", ["45000"]),
  ("The deposit shall be refunded within 30 days after the tenant vacates the house.", "Within how many days is the deposit refunded?", ["30"]),
  ("The tenant shall not sublet the house; a penalty of Rs. 8000 applies if this is breached.", "What is the penalty for subletting the house?", ["8000"]),
  ("Either party shall give 60 days written notice before ending the tenancy.", "How much notice is needed to end the tenancy?", ["60"]),
  ("The rent shall increase by 7 percent after each year.", "By what percentage does the rent increase each year?", ["7"]),
  ("The tenant shall pay a maintenance charge of Rs. 1200 every month.", "How much is the monthly maintenance charge?", ["1200"])],
  "Is parking provided for the tenant?"),
 ("employment", "Employment Agreement", "This agreement is made at Chennai between Suresh (employer) and Fatima (employee).", [
  ("The employee shall receive a monthly salary of Rs. 42000.", "What is the monthly salary?", ["42000"]),
  ("The probation period is 6 months from the date of joining.", "How long is the probation period?", ["6"]),
  ("The employee shall work 48 hours in each week.", "How many hours must the employee work each week?", ["48"]),
  ("The employee is entitled to 18 days of paid leave in each year.", "How many days of paid leave does the employee get each year?", ["18"]),
  ("The employee may take 12 days of sick leave in each year with a medical certificate.", "How many days of sick leave are allowed each year?", ["12"]),
  ("After leaving, the employee shall not join a competitor for 9 months.", "For how long can the employee not join a competitor after leaving?", ["9"]),
  ("Travel expenses shall be reimbursed within 21 days of submitting the bills.", "Within how many days are travel expenses reimbursed?", ["21"]),
  ("The employer may dismiss the employee without notice after 3 written warnings.", "After how many written warnings can the employee be dismissed without notice?", ["3"])],
  "Does the employer provide health insurance?"),
 ("loan", "Loan Agreement", "This agreement is made at Mumbai between Joseph (lender) and Ramesh (borrower).", [
  ("The lender shall lend Rs. 250000 to the borrower.", "What is the loan amount?", ["250000"]),
  ("Interest shall be charged at 11 percent per year.", "What is the yearly interest rate?", ["11"]),
  ("The loan shall be repaid in 36 monthly instalments.", "In how many instalments must the loan be repaid?", ["36"]),
  ("Each instalment shall be Rs. 8185.", "How much is each instalment?", ["8185"]),
  ("A late fee of Rs. 500 shall be charged for each delayed instalment.", "What is the late fee for a delayed instalment?", ["500"]),
  ("If 4 instalments are missed, the lender may demand the full balance at once.", "How many missed instalments let the lender demand the full balance?", ["4"]),
  ("The borrower may repay early on paying a charge of 2 percent of the balance.", "What is the charge for repaying the loan early?", ["2"]),
  ("The borrower has pledged 40 grams of gold as security.", "How much gold is pledged as security?", ["40"])],
  "Who is the guarantor for the loan?"),
 ("sale", "Agreement for Sale of Land", "This agreement is made at Eluru between Lakshmi (seller) and Rahim (buyer).", [
  ("The seller agrees to sell 200 square yards of land to the buyer.", "What is the area of the land being sold?", ["200"]),
  ("The total sale price is Rs. 2400000.", "What is the total sale price?", ["2400000"]),
  ("The buyer has paid an advance of Rs. 350000 on signing.", "How much advance has the buyer paid?", ["350000"]),
  ("The balance shall be paid within 90 days of signing.", "Within how many days must the balance be paid?", ["90"]),
  ("The sale deed shall be registered within 15 days after full payment.", "Within how many days after full payment must the sale deed be registered?", ["15"]),
  ("If the buyer withdraws, the seller may keep 10 percent of the advance.", "What percentage of the advance can the seller keep if the buyer withdraws?", ["10"]),
  ("If the seller withdraws, the seller shall pay the buyer Rs. 100000 as compensation.", "How much compensation is paid if the seller withdraws?", ["100000"]),
  ("The seller shall clear all property taxes due up to the year 2026.", "Up to which year must the seller clear the property taxes?", ["2026"])],
  "What is the survey number of the land?"),
 ("service", "Software Service Agreement", "This agreement is made at Kolkata between Fatima (client) and Suresh (service provider).", [
  ("The service provider shall deliver the software within 120 days.", "Within how many days must the software be delivered?", ["120"]),
  ("The client shall pay a total fee of Rs. 600000.", "What is the total fee for the software?", ["600000"]),
  ("The client shall pay 25 percent of the fee in advance.", "What percentage of the fee is paid in advance?", ["25"]),
  ("Each invoice shall be paid within 45 days of receipt.", "Within how many days must an invoice be paid?", ["45"]),
  ("For each week of delay, the service provider shall pay a penalty of Rs. 7500.", "What is the penalty for each week of delay?", ["7500"]),
  ("The service provider shall fix defects free of charge for 8 months after delivery.", "For how many months are defects fixed free of charge?", ["8"]),
  ("Both parties shall keep confidential information secret for 5 years.", "For how many years must confidential information be kept secret?", ["5"]),
  ("Total liability of the service provider shall not exceed Rs. 900000.", "What is the maximum liability of the service provider?", ["900000"])],
  "Which programming language will be used?"),
]

out = [{"id": d, "title": t, "preamble": p, "unanswerable": u,
        "clauses": [{"text": c, "question": q, "key": k} for c, q, k in cl]} for d, t, p, cl, u in DOCS]
path = Path(__file__).parent / "data" / "en.json"
path.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
print(len(out), "contracts,", sum(len(d["clauses"]) for d in out), "clauses")
