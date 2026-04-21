<?php
namespace Api\Models;

use Api\Config\Database;
use PDO;

class Member {
    private PDO $db;

    public function __construct() {
        $this->db = Database::getConnection();
    }

    public function findByNameAndUser($userId, $name) {
        $stmt = $this->db->prepare("SELECT id FROM members WHERE user_id = ? AND LOWER(name) = LOWER(?)");
        $stmt->execute([$userId, $name]);
        return $stmt->fetch();
    }

    public function create($userId, $name, $color) {
        $stmt = $this->db->prepare("INSERT INTO members (user_id, name, color) VALUES (?, ?, ?)");
        $stmt->execute([$userId, $name, $color]);
        return $this->db->lastInsertId();
    }

    public function getByUser($userId) {
        $stmt = $this->db->prepare("SELECT id, name, color FROM members WHERE user_id = ? ORDER BY created_at ASC");
        $stmt->execute([$userId]);
        $members = $stmt->fetchAll();
        foreach ($members as &$m) {
            $m['id'] = (int)$m['id'];
        }
        return $members;
    }

    public function delete($userId, $memberId) {
        $stmt = $this->db->prepare("SELECT id FROM members WHERE id = ? AND user_id = ?");
        $stmt->execute([$memberId, $userId]);
        if (!$stmt->fetch()) {
            return false;
        }

        $stmt = $this->db->prepare("DELETE FROM members WHERE id = ? AND user_id = ?");
        $stmt->execute([$memberId, $userId]);
        return true;
    }
}
?>
