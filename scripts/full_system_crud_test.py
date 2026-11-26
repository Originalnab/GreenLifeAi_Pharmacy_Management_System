import json
import urllib.request
import urllib.error
import time
import sys

# Force immediate flushing of print statements
sys.stdout.reconfigure(line_buffering=True)

BASE_URL = "http://localhost:8000/api/v1"

class TestReport:
    def __init__(self):
        self.passed = 0
        self.failed = 0
        self.results = []

    def record_pass(self, domain, operation, details=""):
        self.passed += 1
        msg = f"[PASS] {domain:<18} | {operation:<28} | {details}"
        self.results.append((True, msg))
        print(msg, flush=True)

    def record_fail(self, domain, operation, error=""):
        self.failed += 1
        msg = f"[FAIL] {domain:<18} | {operation:<28} | ERROR: {error}"
        self.results.append((False, msg))
        print(msg, flush=True)

    def summary(self):
        print("\n" + "=" * 80, flush=True)
        print(f"FULL-SYSTEM CRUD TEST REPORT: {self.passed} PASSED, {self.failed} FAILED", flush=True)
        print("=" * 80, flush=True)
        return self.failed == 0

report = TestReport()

def api_call(method, path, data=None):
    url = f"{BASE_URL}{path}"
    print(f"--> {method} {path}...", end=" ", flush=True)
    headers = {"Content-Type": "application/json"}
    req_body = json.dumps(data).encode("utf-8") if data is not None else None
    req = urllib.request.Request(url, data=req_body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            status = resp.status
            body = resp.read().decode("utf-8")
            parsed = json.loads(body) if body else {}
            print(f"({status})", flush=True)
            return status, parsed
    except urllib.error.HTTPError as e:
        status = e.code
        body = e.read().decode("utf-8")
        try:
            parsed = json.loads(body) if body else {}
        except:
            parsed = {"raw": body}
        print(f"({status})", flush=True)
        return status, parsed
    except Exception as e:
        print(f"(Exception: {e})", flush=True)
        return 500, {"error": str(e)}

def run_tests():
    ts = int(time.time())
    print(f"Starting Full-System CRUD Test Suite at {time.ctime()} (Timestamp: {ts})\n", flush=True)

    # =========================================================================
    # DOMAIN 1: AUTHENTICATION & STAFF USER MANAGEMENT (CRUD)
    # =========================================================================
    domain = "Auth / Users"
    username = f"tst_pharma_{ts}"
    temp_pass = f"GreenLife#{ts % 10000}"
    new_pass = f"PermanentPass#{ts}!"
    user_id = None

    # CREATE
    status, res = api_call("POST", "/admin/users/", {
        "username": username,
        "first_name": "Test",
        "last_name": "Pharmacist",
        "email": f"{username}@test.com",
        "dob": "1994-08-12",
        "phone": "+233241112233",
        "role": "Pharmacist",
        "password": temp_pass
    })
    if status == 201 and "user" in res:
        user_id = res["user"]["id"]
        report.record_pass(domain, "Create Staff User", f"Created user {username} (ID: {user_id})")
    else:
        report.record_fail(domain, "Create Staff User", f"{status} - {res}")

    # READ (List & Detail)
    if user_id:
        status, res = api_call("GET", f"/admin/users/{user_id}/")
        if status == 200 and res.get("username") == username:
            report.record_pass(domain, "Read Staff User Detail", f"Fetched user {username}")
        else:
            report.record_fail(domain, "Read Staff User Detail", f"{status} - {res}")

    # UPDATE (Profile details)
    if user_id:
        status, res = api_call("PATCH", f"/admin/users/{user_id}/", {
            "phone": "+233249998877",
            "first_name": "UpdatedTest"
        })
        if status == 200 and res.get("phone") == "+233249998877":
            report.record_pass(domain, "Update Staff Profile", "Updated phone & name")
        else:
            report.record_fail(domain, "Update Staff Profile", f"{status} - {res}")

    # UPDATE (Password Lifecycle: Temp -> Permanent)
    if user_id:
        # Login with temp pass
        status, res = api_call("POST", "/auth/login/", {"username": username, "password": temp_pass})
        if status == 200 and res.get("user", {}).get("must_change_password") is True:
            report.record_pass(domain, "Temp Password Login", "Successfully signed in; must_change_password=True")
        else:
            report.record_fail(domain, "Temp Password Login", f"{status} - {res}")

        # Change password
        status, res = api_call("POST", "/auth/change-password/", {
            "user_id": user_id,
            "current_password": temp_pass,
            "new_password": new_pass
        })
        if status == 200 and res.get("success") is True:
            report.record_pass(domain, "Change Password API", "Permanent password set")
        else:
            report.record_fail(domain, "Change Password API", f"{status} - {res}")

        # Verify old temp pass is terminated
        status, res = api_call("POST", "/auth/login/", {"username": username, "password": temp_pass})
        if status in [400, 401]:
            report.record_pass(domain, "Terminate Temp Pass", "Old temp pass rejected (401)")
        else:
            report.record_fail(domain, "Terminate Temp Pass", f"Old pass should be rejected! Got {status}")

        # Verify new permanent pass works
        status, res = api_call("POST", "/auth/login/", {"username": username, "password": new_pass})
        if status == 200 and res.get("user", {}).get("must_change_password") is False:
            report.record_pass(domain, "Permanent Pass Login", "New pass logged in; must_change_password=False")
        else:
            report.record_fail(domain, "Permanent Pass Login", f"{status} - {res}")

    # DEACTIVATE & DELETE
    if user_id:
        # Deactivate
        status, res = api_call("POST", f"/admin/users/{user_id}/status/", {"is_active": False})
        if status == 200 and res.get("user", {}).get("is_active") is False:
            report.record_pass(domain, "Deactivate Staff User", "Set is_active=False")
        else:
            report.record_fail(domain, "Deactivate Staff User", f"{status} - {res}")

        # Delete user
        status, res = api_call("DELETE", f"/admin/users/{user_id}/")
        if status in [200, 204]:
            report.record_pass(domain, "Delete Staff User", f"Deleted user {user_id}")
        else:
            report.record_fail(domain, "Delete Staff User", f"{status} - {res}")

    # =========================================================================
    # DOMAIN 2: CATALOGUE & FORMULARY (CRUD)
    # =========================================================================
    domain = "Catalogue"
    cat_id = None
    prod_id = None
    cat_code = f"CAT-{ts % 100000}"

    # CREATE Category
    status, res = api_call("POST", "/catalogue/categories/", {
        "code": cat_code,
        "name": f"Test Category {ts}",
        "description": "Formulary unit test category",
        "is_active": True
    })
    if status == 201:
        cat_id = res["id"]
        report.record_pass(domain, "Create Category", f"Category {cat_code} (ID: {cat_id})")
    else:
        report.record_fail(domain, "Create Category", f"{status} - {res}")

    # CREATE Product
    status, res = api_call("POST", "/catalogue/products/", {
        "brand_name": f"TST_Amoxicillin_{ts}",
        "generic_name": "Amoxicillin Trihydrate",
        "category": cat_id,
        "cost_price_base": "12.50",
        "selling_price_base": "18.00",
        "reorder_level_base": "25",
        "base_dispensing_unit": "Capsule",
        "storage_condition": "ROOM_TEMP",
        "is_active": True
    })
    if status == 201:
        prod_id = res["id"]
        report.record_pass(domain, "Create Product", f"Product TST_Amoxicillin_{ts} (ID: {prod_id})")
    else:
        report.record_fail(domain, "Create Product", f"{status} - {res}")

    # READ Product
    if prod_id:
        status, res = api_call("GET", f"/catalogue/products/{prod_id}/")
        if status == 200 and float(res.get("selling_price_base", 0)) == 18.0:
            report.record_pass(domain, "Read Product Detail", f"Verified product {prod_id}")
        else:
            report.record_fail(domain, "Read Product Detail", f"{status} - {res}")

    # UPDATE Product
    if prod_id:
        status, res = api_call("PATCH", f"/catalogue/products/{prod_id}/", {
            "selling_price_base": "22.50",
            "reorder_level_base": "30"
        })
        if status == 200 and float(res.get("selling_price_base", 0)) == 22.5:
            report.record_pass(domain, "Update Product", "Updated selling price to 22.50")
        else:
            report.record_fail(domain, "Update Product", f"{status} - {res}")

    # DELETE Product
    if prod_id:
        status, res = api_call("DELETE", f"/catalogue/products/{prod_id}/")
        if status in [200, 204]:
            report.record_pass(domain, "Delete Product", f"Deleted product {prod_id}")
        else:
            report.record_fail(domain, "Delete Product", f"{status} - {res}")

    # DELETE Category
    if cat_id:
        status, res = api_call("DELETE", f"/catalogue/categories/{cat_id}/")
        if status in [200, 204]:
            report.record_pass(domain, "Delete Category", f"Deleted category {cat_id}")
        else:
            report.record_fail(domain, "Delete Category", f"{status} - {res}")

    # =========================================================================
    # DOMAIN 3: PARTIES - SUPPLIERS & CUSTOMERS (CRUD)
    # =========================================================================
    domain = "Parties"
    sup_id = None
    cust_id = None
    sup_code = f"SUP-{ts % 100000}"
    cust_code = f"CUST-{ts % 100000}"

    # CREATE Supplier
    status, res = api_call("POST", "/parties/suppliers/", {
        "code": sup_code,
        "name": f"TST_Wholesale_Logistics_{ts}",
        "telephone": "+233245556677",
        "email": f"wholesale_{ts}@test.com",
        "payment_terms_days": 30,
        "is_active": True
    })
    if status == 201:
        sup_id = res["id"]
        report.record_pass(domain, "Create Supplier", f"Supplier {sup_code} (ID: {sup_id})")
    else:
        report.record_fail(domain, "Create Supplier", f"{status} - {res}")

    # READ Supplier
    if sup_id:
        status, res = api_call("GET", f"/parties/suppliers/{sup_id}/")
        if status == 200 and res.get("code") == sup_code:
            report.record_pass(domain, "Read Supplier Detail", f"Fetched supplier {sup_code}")
        else:
            report.record_fail(domain, "Read Supplier Detail", f"{status} - {res}")

    # UPDATE Supplier
    if sup_id:
        status, res = api_call("PATCH", f"/parties/suppliers/{sup_id}/", {
            "payment_terms_days": 45,
            "telephone": "+233249990011"
        })
        if status == 200 and res.get("payment_terms_days") == 45:
            report.record_pass(domain, "Update Supplier", "Updated payment terms to 45 days")
        else:
            report.record_fail(domain, "Update Supplier", f"{status} - {res}")

    # CREATE Customer
    status, res = api_call("POST", "/parties/customers/", {
        "customer_code": cust_code,
        "name": f"TST_Patient_{ts}",
        "phone": "+233241239999",
        "email": f"patient_{ts}@test.com",
        "credit_limit": "500.00",
        "is_active": True
    })
    if status == 201:
        cust_id = res["id"]
        report.record_pass(domain, "Create Customer", f"Customer {cust_code} (ID: {cust_id})")
    else:
        report.record_fail(domain, "Create Customer", f"{status} - {res}")

    # READ Customer
    if cust_id:
        status, res = api_call("GET", f"/parties/customers/{cust_id}/")
        if status == 200 and res.get("customer_code") == cust_code:
            report.record_pass(domain, "Read Customer Detail", f"Fetched customer {cust_code}")
        else:
            report.record_fail(domain, "Read Customer Detail", f"{status} - {res}")

    # UPDATE Customer
    if cust_id:
        status, res = api_call("PATCH", f"/parties/customers/{cust_id}/", {
            "credit_limit": "750.00",
            "phone": "+233248887766"
        })
        if status == 200 and float(res.get("credit_limit", 0)) == 750.0:
            report.record_pass(domain, "Update Customer", "Updated credit limit to 750.00")
        else:
            report.record_fail(domain, "Update Customer", f"{status} - {res}")

    # DELETE Customer
    if cust_id:
        status, res = api_call("DELETE", f"/parties/customers/{cust_id}/")
        if status in [200, 204]:
            report.record_pass(domain, "Delete Customer", f"Deleted customer {cust_id}")
        else:
            report.record_fail(domain, "Delete Customer", f"{status} - {res}")

    # Standalone Supplier DELETE test (Supplier with no active orders)
    standalone_sup_code = f"SUP-DEL-{ts % 100000}"
    status, del_sup_res = api_call("POST", "/parties/suppliers/", {
        "code": standalone_sup_code,
        "name": f"TST_Delete_Supplier_{ts}",
        "telephone": "+233240001122",
        "is_active": True
    })
    if status == 201 and "id" in del_sup_res:
        del_sup_id = del_sup_res["id"]
        status, _ = api_call("DELETE", f"/parties/suppliers/{del_sup_id}/")
        if status in [200, 204]:
            report.record_pass(domain, "Delete Supplier", f"Deleted standalone supplier {standalone_sup_code}")
        else:
            report.record_fail(domain, "Delete Supplier", f"Failed to delete standalone supplier: {status}")

    # =========================================================================
    # DOMAIN 4 & 5: PROCUREMENT -> INVENTORY BATCHES (CRUD & APPROVAL)
    # =========================================================================
    domain = "Procurement / Stock"
    po_id = None
    batch_prod_id = None

    # Create product for stock intake
    status, res = api_call("POST", "/catalogue/products/", {
        "brand_name": f"TST_Paracetamol_{ts}",
        "generic_name": "Paracetamol 500mg",
        "cost_price_base": "2.00",
        "selling_price_base": "3.50",
        "base_dispensing_unit": "Tablet",
        "is_active": True
    })
    if status == 201:
        batch_prod_id = res["id"]
        report.record_pass(domain, "Create Stock Product", f"Created product {batch_prod_id}")
    else:
        report.record_fail(domain, "Create Stock Product", f"{status} - {res}")

    # CREATE Purchase Order
    if batch_prod_id and sup_id:
        status, res = api_call("POST", "/procurement/orders/", {
            "supplier_id": sup_id,
            "lines": [
                {
                    "product_id": batch_prod_id,
                    "quantity": 100,
                    "unit_cost": 2.00
                }
            ]
        })
        if status == 201:
            po_id = res["id"]
            report.record_pass(domain, "Create Purchase Order", f"PO created (ID: {po_id}, Total: {res.get('total_estimated_cost')})")
        else:
            report.record_fail(domain, "Create Purchase Order", f"{status} - {res}")

    # READ Purchase Order
    if po_id:
        status, res = api_call("GET", f"/procurement/orders/{po_id}/")
        if status == 200 and res.get("status") in ["DRAFT", "PENDING", "SUBMITTED"]:
            report.record_pass(domain, "Read Purchase Order", f"PO status: {res.get('status')}")
        else:
            report.record_fail(domain, "Read Purchase Order", f"{status} - {res}")

    # APPROVE Purchase Order -> Posts GRN & Creates Batch
    batch_id = None
    if po_id:
        status, res = api_call("POST", f"/procurement/orders/{po_id}/approve/")
        if status == 200 and res.get("status") in ["COMPLETED", "APPROVED"]:
            report.record_pass(domain, "Approve PO & Post GRN", f"PO marked COMPLETED; physical stock receipt generated")
        else:
            report.record_fail(domain, "Approve PO & Post GRN", f"{status} - {res}")

        # READ Batches for this product
        status, res = api_call("GET", f"/inventory/batches/?product_id={batch_prod_id}")
        batches = res if isinstance(res, list) else res.get("results", [])
        matched_batch = next((b for b in batches if b.get("product") == batch_prod_id), None)
        if matched_batch:
            batch_id = matched_batch["id"]
            report.record_pass("Inventory", "Read Stock Batch", f"Created Batch {matched_batch.get('batch_number')} (Qty: {matched_batch.get('quantity_on_hand')})")
        else:
            report.record_fail("Inventory", "Read Stock Batch", f"No batch found for product {batch_prod_id}")

    # UPDATE Batch attributes
    if batch_id:
        status, res = api_call("PATCH", f"/inventory/batches/{batch_id}/", {
            "is_active": True
        })
        if status == 200:
            report.record_pass("Inventory", "Update Batch", f"Updated batch {batch_id}")
        else:
            report.record_fail("Inventory", "Update Batch", f"{status} - {res}")

    # =========================================================================
    # DOMAIN 6: POINT OF SALE (POS), SHIFTS, CHECKOUT & RETURNS (CRUD)
    # =========================================================================
    domain = "POS / Sales"
    shift_id = None
    sale_id = None
    draft_id = None

    # CREATE Draft Sale
    if batch_prod_id:
        status, res = api_call("POST", "/sales/drafts/", {
            "customer_name": f"Walk-in Draft {ts}",
            "cart_payload": [
                {
                    "productId": batch_prod_id,
                    "productName": "Paracetamol 500mg",
                    "quantity": 2,
                    "unitPrice": 3.50
                }
            ],
            "subtotal": "7.00",
            "total": "7.00"
        })
        if status == 201:
            draft_id = res["id"]
            report.record_pass(domain, "Create Draft Sale", f"Saved draft {draft_id}")
        else:
            report.record_fail(domain, "Create Draft Sale", f"{status} - {res}")

    # READ Draft Sale
    if draft_id:
        status, res = api_call("GET", f"/sales/drafts/{draft_id}/")
        if status == 200:
            report.record_pass(domain, "Read Draft Sale", f"Fetched draft {draft_id}")
        else:
            report.record_fail(domain, "Read Draft Sale", f"{status} - {res}")

    # DELETE Draft Sale
    if draft_id:
        status, res = api_call("DELETE", f"/sales/drafts/{draft_id}/")
        if status in [200, 204]:
            report.record_pass(domain, "Delete Draft Sale", f"Deleted draft {draft_id}")
        else:
            report.record_fail(domain, "Delete Draft Sale", f"{status} - {res}")

    # OPEN / RETRIEVE Cash Shift
    shift_num = f"SHF-{ts % 100000}"
    status, res = api_call("POST", "/sales/shifts/", {
        "shift_number": shift_num,
        "opening_float": "100.00",
        "status": "OPEN"
    })
    if status in [200, 201]:
        shift_id = res["id"]
        report.record_pass(domain, "Open Cashier Shift", f"Active shift verified (ID: {shift_id})")
    else:
        report.record_fail(domain, "Open Cashier Shift", f"{status} - {res}")

    # READ Active Shift
    if shift_id:
        status, res = api_call("GET", f"/sales/shifts/{shift_id}/")
        if status == 200 and res.get("status") == "OPEN":
            report.record_pass(domain, "Read Active Shift", f"Verified active shift {shift_id}")
        else:
            report.record_fail(domain, "Read Active Shift", f"{status} - {res}")

    # PROCESS CHECKOUT (Atomic Sale with FEFO deduction)
    sale_line_id = None
    if batch_prod_id:
        status, res = api_call("POST", "/sales/orders/checkout/", {
            "cash_shift_id": shift_id,
            "customer_type": "WALK_IN",
            "items": [
                {
                    "product_id": batch_prod_id,
                    "quantity": 10,
                    "unit_price": 3.50
                }
            ],
            "tenders": [
                {
                    "tender_type": "CASH",
                    "amount": 35.00
                }
            ]
        })
        if status == 201 and "receipt_number" in res:
            sale_id = res["id"]
            lines = res.get("lines", [])
            sale_line_id = lines[0]["id"] if lines else None
            report.record_pass(domain, "Process Checkout (Sale)", f"Receipt {res.get('receipt_number')} - $35.00 Cash")
        else:
            report.record_fail(domain, "Process Checkout (Sale)", f"{status} - {res}")

    # READ Sale Order Detail
    if sale_id:
        status, res = api_call("GET", f"/sales/orders/{sale_id}/")
        if status == 200 and res.get("status") == "COMPLETED":
            report.record_pass(domain, "Read Sale Receipt", f"Verified completed sale {sale_id}")
        else:
            report.record_fail(domain, "Read Sale Receipt", f"{status} - {res}")

    # PROCESS SALE RETURN (Refund & Restock)
    if sale_id and sale_line_id:
        status, res = api_call("POST", "/sales/returns/", {
            "sale_id": sale_id,
            "refund_method": "CASH",
            "total_refund_amount": "7.00",
            "return_reason": "Patient unneeded dosage",
            "is_restocked_to_inventory": True,
            "returned_items": [
                {
                    "sale_line_id": sale_line_id,
                    "quantity_returned": 2,
                    "refund_amount": "7.00"
                }
            ]
        })
        if status == 201:
            report.record_pass(domain, "Process Sale Return", f"Return {res.get('return_number')} processed with $7.00 refund")
        else:
            report.record_fail(domain, "Process Sale Return", f"{status} - {res}")

    # CLOSE Cash Shift
    if shift_id:
        status, res = api_call("POST", f"/sales/shifts/{shift_id}/close/", {
            "closing_counted_cash": "128.00",
            "notes": "End of shift reconciliation"
        })
        if status in [200, 204]:
            report.record_pass(domain, "Close Cashier Shift", f"Closed shift {shift_id}")
        else:
            report.record_fail(domain, "Close Cashier Shift", f"{status} - {res}")

    # =========================================================================
    # DOMAIN 7: FINANCE - EXPENSES & LOANS (CRUD)
    # =========================================================================
    domain = "Finance"
    exp_id = None
    loan_id = None

    # Get expense category
    status, res = api_call("GET", "/finance/expense-categories/")
    cats = res if isinstance(res, list) else res.get("results", [])
    exp_cat_id = cats[0]["id"] if cats else None

    # Get admin user ID for approval
    status, users_res = api_call("GET", "/admin/users/")
    user_list = users_res if isinstance(users_res, list) else users_res.get("results", [])
    admin_user = next((u for u in user_list if u.get("role") == "Super Admin"), user_list[0] if user_list else None)
    admin_id = admin_user["id"] if admin_user else None

    # CREATE Expense
    if exp_cat_id and admin_id:
        status, res = api_call("POST", "/finance/expenses/", {
            "category": exp_cat_id,
            "voucher_number": f"VOUCH-{ts % 100000}",
            "amount": "45.00",
            "disbursed_to": "CleanCity Waste Management",
            "purpose": "Facility sanitization",
            "approved_by": admin_id
        })
        if status == 201:
            exp_id = res["id"]
            report.record_pass(domain, "Create Expense", f"Voucher created (ID: {exp_id})")
        else:
            report.record_fail(domain, "Create Expense", f"{status} - {res}")

    # READ Expense
    if exp_id:
        status, res = api_call("GET", f"/finance/expenses/{exp_id}/")
        if status == 200 and float(res.get("amount", 0)) == 45.0:
            report.record_pass(domain, "Read Expense Detail", f"Fetched expense {exp_id}")
        else:
            report.record_fail(domain, "Read Expense Detail", f"{status} - {res}")

    # UPDATE Expense
    if exp_id:
        status, res = api_call("PATCH", f"/finance/expenses/{exp_id}/", {
            "amount": "50.00",
            "purpose": "Facility deep sanitization"
        })
        if status == 200 and float(res.get("amount", 0)) == 50.0:
            report.record_pass(domain, "Update Expense", "Updated expense amount to $50.00")
        else:
            report.record_fail(domain, "Update Expense", f"{status} - {res}")

    # DELETE Expense
    if exp_id:
        status, res = api_call("DELETE", f"/finance/expenses/{exp_id}/")
        if status in [200, 204]:
            report.record_pass(domain, "Delete Expense", f"Deleted expense {exp_id}")
        else:
            report.record_fail(domain, "Delete Expense", f"{status} - {res}")

    # CREATE Business Loan
    status, res = api_call("POST", "/finance/loans/", {
        "borrower_name": f"TST_Equipment_Vendor_{ts}",
        "principal_amount": "5000.00",
        "interest_rate_percent": "5.00",
        "total_repayable_amount": "5250.00",
        "total_repaid_amount": "0.00",
        "status": "ACTIVE"
    })
    if status == 201:
        loan_id = res["id"]
        report.record_pass(domain, "Create Business Loan", f"Loan registered (ID: {loan_id})")
    else:
        report.record_fail(domain, "Create Business Loan", f"{status} - {res}")

    # READ Business Loan
    if loan_id:
        status, res = api_call("GET", f"/finance/loans/{loan_id}/")
        if status == 200 and float(res.get("principal_amount", 0)) == 5000.0:
            report.record_pass(domain, "Read Loan Detail", f"Fetched loan {loan_id}")
        else:
            report.record_fail(domain, "Read Loan Detail", f"{status} - {res}")

    # UPDATE Business Loan (Repayment)
    if loan_id:
        status, res = api_call("PATCH", f"/finance/loans/{loan_id}/", {
            "total_repaid_amount": "1250.00"
        })
        if status == 200 and float(res.get("total_repaid_amount", 0)) == 1250.0:
            report.record_pass(domain, "Update Loan (Repayment)", "Recorded repayment installment ($1,250.00)")
        else:
            report.record_fail(domain, "Update Loan (Repayment)", f"{status} - {res}")

    # DELETE Business Loan
    if loan_id:
        status, res = api_call("DELETE", f"/finance/loans/{loan_id}/")
        if status in [200, 204]:
            report.record_pass(domain, "Delete Loan", f"Deleted loan {loan_id}")
        else:
            report.record_fail(domain, "Delete Loan", f"{status} - {res}")

    # =========================================================================
    # DOMAIN 8: ADMINISTRATION & STORAGE LOCATIONS (CRUD)
    # =========================================================================
    domain = "Storage / Admin"
    loc_id = None
    loc_code = f"LOC-{ts % 100000}"

    # CREATE Storage Location
    status, res = api_call("POST", "/admin/locations/", {
        "code": loc_code,
        "name": f"TST_Cold_Room_Shelf_{ts}",
        "type": "COLD_CHAIN_FRIDGE",
        "temperature_range": "2°C - 8°C",
        "description": "Biologicals storage refrigerator",
        "is_active": True
    })
    if status == 201:
        loc_id = res["id"]
        report.record_pass(domain, "Create Storage Location", f"Location {loc_code} (ID: {loc_id})")
    else:
        report.record_fail(domain, "Create Storage Location", f"{status} - {res}")

    # READ Storage Location
    if loc_id:
        status, res = api_call("GET", f"/admin/locations/{loc_id}/")
        if status == 200 and res.get("code") == loc_code:
            report.record_pass(domain, "Read Storage Location", f"Fetched location {loc_code}")
        else:
            report.record_fail(domain, "Read Storage Location", f"{status} - {res}")

    # UPDATE Storage Location
    if loc_id:
        status, res = api_call("PATCH", f"/admin/locations/{loc_id}/", {
            "temperature_range": "2°C - 6°C",
            "name": f"TST_Ultra_Cold_Vault_{ts}"
        })
        if status == 200 and res.get("temperature_range") == "2°C - 6°C":
            report.record_pass(domain, "Update Storage Location", "Updated temperature range & facility name")
        else:
            report.record_fail(domain, "Update Storage Location", f"{status} - {res}")

    # DELETE Storage Location
    if loc_id:
        status, res = api_call("DELETE", f"/admin/locations/{loc_id}/")
        if status in [200, 204]:
            report.record_pass(domain, "Delete Storage Location", f"Deleted location {loc_id}")
        else:
            report.record_fail(domain, "Delete Storage Location", f"{status} - {res}")

    # AUDIT TRAIL VERIFICATION
    status, res = api_call("GET", "/audit/events/?page_size=10")
    events = res if isinstance(res, list) else res.get("results", [])
    if status == 200 and len(events) > 0:
        report.record_pass("Audit Trail", "Read Audit Logs", f"Found {len(events)} recent system audit events logged in DB")
    else:
        report.record_fail("Audit Trail", "Read Audit Logs", f"Failed to retrieve audit events: {status}")

    # Summary
    success = report.summary()
    sys.exit(0 if success else 1)

if __name__ == "__main__":
    run_tests()
