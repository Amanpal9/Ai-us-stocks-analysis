<?php
namespace Api\Models;

use Api\Config\Database;
use Exception;
use PDO;

class Expense {
    private PDO $db;

    public function __construct() {
        $this->db = Database::getConnection();
    }

    public function create($userId, $desc, $amount, $paidBy, $category, $splitMethod, $expenseDate, $splits) {
        $stmt = $this->db->prepare("SELECT id FROM members WHERE id = ? AND user_id = ?");
        $stmt->execute([$paidBy, $userId]);
        if (!$stmt->fetch()) {
            throw new Exception("Invalid payer");
        }

        $this->db->beginTransaction();
        try {
            $stmt = $this->db->prepare("INSERT INTO expenses (user_id, description, amount, paid_by, category, split_method, expense_date) VALUES (?, ?, ?, ?, ?, ?, ?)");
            $stmt->execute([$userId, $desc, $amount, $paidBy, $category, $splitMethod, $expenseDate]);
            $expenseId = $this->db->lastInsertId();

            $splitStmt = $this->db->prepare("INSERT INTO expense_splits (expense_id, member_id, amount) VALUES (?, ?, ?)");
            foreach ($splits as $splitMemberId => $splitAmount) {
                $splitStmt->execute([(int)$expenseId, (int)$splitMemberId, floatval($splitAmount)]);
            }

            $this->db->commit();
            return $expenseId;
        } catch (Exception $e) {
            $this->db->rollBack();
            throw $e;
        }
    }

    public function update($userId, $expenseId, $desc, $amount, $paidBy, $category, $splitMethod, $expenseDate, $splits) {
        $stmt = $this->db->prepare("SELECT id FROM expenses WHERE id = ? AND user_id = ?");
        $stmt->execute([$expenseId, $userId]);
        if (!$stmt->fetch()) {
            throw new Exception("Expense not found");
        }

        $stmt = $this->db->prepare("SELECT id FROM members WHERE id = ? AND user_id = ?");
        $stmt->execute([$paidBy, $userId]);
        if (!$stmt->fetch()) {
            throw new Exception("Invalid payer");
        }

        $this->db->beginTransaction();
        try {
            $stmt = $this->db->prepare("UPDATE expenses SET description = ?, amount = ?, paid_by = ?, category = ?, split_method = ?, expense_date = ? WHERE id = ?");
            $stmt->execute([$desc, $amount, $paidBy, $category, $splitMethod, $expenseDate, $expenseId]);

            $delStmt = $this->db->prepare("DELETE FROM expense_splits WHERE expense_id = ?");
            $delStmt->execute([$expenseId]);

            $splitStmt = $this->db->prepare("INSERT INTO expense_splits (expense_id, member_id, amount) VALUES (?, ?, ?)");
            foreach ($splits as $splitMemberId => $splitAmount) {
                $splitStmt->execute([$expenseId, (int)$splitMemberId, floatval($splitAmount)]);
            }

            $this->db->commit();
            return true;
        } catch (Exception $e) {
            $this->db->rollBack();
            throw $e;
        }
    }

    public function getByUser($userId) {
        $stmt = $this->db->prepare("
            SELECT id, description, amount, paid_by, category, split_method, expense_date
            FROM expenses
            WHERE user_id = ?
            ORDER BY expense_date DESC
        ");
        $stmt->execute([$userId]);
        $expenses = $stmt->fetchAll();

        $splitStmt = $this->db->prepare("SELECT member_id, amount FROM expense_splits WHERE expense_id = ?");

        foreach ($expenses as &$exp) {
            $exp['id'] = (int)$exp['id'];
            $exp['amount'] = floatval($exp['amount']);
            $exp['paid_by'] = (int)$exp['paid_by'];

            $splitStmt->execute([$exp['id']]);
            $splitRows = $splitStmt->fetchAll();
            $splits = [];
            foreach ($splitRows as $s) {
                $splits[(string)$s['member_id']] = floatval($s['amount']);
            }
            $exp['splits'] = $splits;
        }

        return $expenses;
    }

    public function delete($userId, $expenseId) {
        $stmt = $this->db->prepare("SELECT id FROM expenses WHERE id = ? AND user_id = ?");
        $stmt->execute([$expenseId, $userId]);
        if (!$stmt->fetch()) {
            return false;
        }

        $stmt = $this->db->prepare("DELETE FROM expenses WHERE id = ? AND user_id = ?");
        $stmt->execute([$expenseId, $userId]);
        return true;
    }

    public function clearAll($userId) {
        $this->db->beginTransaction();
        try {
            $stmt = $this->db->prepare("DELETE FROM expenses WHERE user_id = ?");
            $stmt->execute([$userId]);

            $stmt = $this->db->prepare("DELETE FROM members WHERE user_id = ?");
            $stmt->execute([$userId]);

            $this->db->commit();
            return true;
        } catch (Exception $e) {
            $this->db->rollBack();
            return false;
        }
    }
}
?>
