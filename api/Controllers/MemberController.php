<?php
namespace Api\Controllers;

use Api\Core\Controller;
use Api\Models\Member;

class MemberController extends Controller {
    private Member $memberModel;

    public function __construct() {
        $this->memberModel = new Member();
    }

    public function handleAddMember() {
        $userId = $this->requireAuth();
        $data = $this->getPostData();

        $name = trim($data['name'] ?? '');
        $color = trim($data['color'] ?? '#7c3aed');

        if (empty($name) || strlen($name) < 1) {
            $this->jsonResponse(['success' => false, 'message' => 'Name is required']);
        }
        if (strlen($name) > 100) {
            $this->jsonResponse(['success' => false, 'message' => 'Name is too long']);
        }

        if ($this->memberModel->findByNameAndUser($userId, $name)) {
            $this->jsonResponse(['success' => false, 'message' => 'Member already exists']);
        }

        $memberId = $this->memberModel->create($userId, $name, $color);

        $this->jsonResponse([
            'success' => true,
            'message' => 'Member added',
            'member' => [
                'id' => (int)$memberId,
                'name' => $name,
                'color' => $color
            ]
        ]);
    }

    public function handleGetMembers() {
        $userId = $this->requireAuth();
        $members = $this->memberModel->getByUser($userId);
        $this->jsonResponse(['success' => true, 'members' => $members]);
    }

    public function handleDeleteMember() {
        $userId = $this->requireAuth();
        $data = $this->getPostData();
        $memberId = (int)($data['member_id'] ?? 0);

        if ($memberId <= 0) {
            $this->jsonResponse(['success' => false, 'message' => 'Invalid member ID']);
        }

        if (!$this->memberModel->delete($userId, $memberId)) {
            $this->jsonResponse(['success' => false, 'message' => 'Member not found']);
        }

        $this->jsonResponse(['success' => true, 'message' => 'Member deleted']);
    }
}
?>
