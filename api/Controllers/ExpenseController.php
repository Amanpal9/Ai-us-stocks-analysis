<?php
namespace Api\Controllers;

use Api\Core\Controller;
use Api\Models\Expense;
use Api\Models\Member;
use Exception;

class ExpenseController extends Controller {
    private Expense $expenseModel;
    private Member $memberModel;

    public function __construct() {
        $this->expenseModel = new Expense();
        $this->memberModel = new Member();
    }

    public function handleAddExpense() {
        $userId = $this->requireAuth();
        $data = $this->getPostData();

        $desc = trim($data['description'] ?? '');
        $amount = floatval($data['amount'] ?? 0);
        $paidBy = (int)($data['paid_by'] ?? 0);
        $category = trim($data['category'] ?? 'other');
        $splitMethod = trim($data['split_method'] ?? 'equal');
        $splits = $data['splits'] ?? [];
        $expenseDate = $data['expense_date'] ?? date('Y-m-d H:i:s');

        // Validation
        if (empty($desc)) $this->jsonResponse(['success' => false, 'message' => 'Description is required']);
        if ($amount <= 0) $this->jsonResponse(['success' => false, 'message' => 'Amount must be positive']);
        if ($paidBy <= 0) $this->jsonResponse(['success' => false, 'message' => 'Paid by is required']);
        if (empty($splits)) $this->jsonResponse(['success' => false, 'message' => 'At least one split is required']);

        try {
            $expenseId = $this->expenseModel->create($userId, $desc, $amount, $paidBy, $category, $splitMethod, $expenseDate, $splits);
            
            $this->jsonResponse([
                'success' => true,
                'message' => 'Expense added',
                'expense' => [
                    'id' => (int)$expenseId,
                    'description' => $desc,
                    'amount' => $amount,
                    'paid_by' => $paidBy,
                    'category' => $category,
                    'split_method' => $splitMethod,
                    'splits' => $splits,
                    'expense_date' => $expenseDate
                ]
            ]);
        } catch (Exception $e) {
            $this->jsonResponse(['success' => false, 'message' => 'Failed to add expense: ' . $e->getMessage()]);
        }
    }

    public function handleEditExpense() {
        $userId = $this->requireAuth();
        $data = $this->getPostData();

        $expenseId = (int)($data['expense_id'] ?? 0);
        $desc = trim($data['description'] ?? '');
        $amount = floatval($data['amount'] ?? 0);
        $paidBy = (int)($data['paid_by'] ?? 0);
        $category = trim($data['category'] ?? 'other');
        $splitMethod = trim($data['split_method'] ?? 'equal');
        $splits = $data['splits'] ?? [];
        $expenseDate = $data['expense_date'] ?? date('Y-m-d H:i:s');

        if ($expenseId <= 0) $this->jsonResponse(['success' => false, 'message' => 'Invalid expense ID']);
        if (empty($desc)) $this->jsonResponse(['success' => false, 'message' => 'Description is required']);
        if ($amount <= 0) $this->jsonResponse(['success' => false, 'message' => 'Amount must be positive']);
        if ($paidBy <= 0) $this->jsonResponse(['success' => false, 'message' => 'Paid by is required']);
        if (empty($splits)) $this->jsonResponse(['success' => false, 'message' => 'At least one split is required']);

        try {
            $this->expenseModel->update($userId, $expenseId, $desc, $amount, $paidBy, $category, $splitMethod, $expenseDate, $splits);

            $this->jsonResponse([
                'success' => true,
                'message' => 'Expense updated',
                'expense' => [
                    'id' => $expenseId,
                    'description' => $desc,
                    'amount' => $amount,
                    'paid_by' => $paidBy,
                    'category' => $category,
                    'split_method' => $splitMethod,
                    'splits' => $splits,
                    'expense_date' => $expenseDate
                ]
            ]);
        } catch (Exception $e) {
            $this->jsonResponse(['success' => false, 'message' => 'Failed to update expense: ' . $e->getMessage()]);
        }
    }

    public function handleGetExpenses() {
        $userId = $this->requireAuth();
        $expenses = $this->expenseModel->getByUser($userId);
        $this->jsonResponse(['success' => true, 'expenses' => $expenses]);
    }

    public function handleDeleteExpense() {
        $userId = $this->requireAuth();
        $data = $this->getPostData();
        $expenseId = (int)($data['expense_id'] ?? 0);

        if ($expenseId <= 0) $this->jsonResponse(['success' => false, 'message' => 'Invalid expense ID']);

        if (!$this->expenseModel->delete($userId, $expenseId)) {
            $this->jsonResponse(['success' => false, 'message' => 'Expense not found']);
        }

        $this->jsonResponse(['success' => true, 'message' => 'Expense deleted']);
    }

    public function handleGetAll() {
        $userId = $this->requireAuth();
        
        $members = $this->memberModel->getByUser($userId);
        $expenses = $this->expenseModel->getByUser($userId);

        $this->jsonResponse([
            'success' => true,
            'members' => $members,
            'expenses' => $expenses
        ]);
    }

    public function handleClearAll() {
        $userId = $this->requireAuth();

        if ($this->expenseModel->clearAll($userId)) {
            $this->jsonResponse(['success' => true, 'message' => 'All data cleared']);
        } else {
            $this->jsonResponse(['success' => false, 'message' => 'Failed to clear data']);
        }
    }
}
?>
