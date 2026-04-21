<?php
namespace Api\Core;

class Controller {
    protected function requireAuth() {
        if (!isset($_SESSION['user_id'])) {
            $this->jsonResponse(['success' => false, 'message' => 'Not authenticated'], 401);
        }
        return $_SESSION['user_id'];
    }

    protected function getPostData() {
        return json_decode(file_get_contents('php://input'), true) ?? [];
    }
    
    protected function jsonResponse($data, $statusCode = 200) {
        http_response_code($statusCode);
        echo json_encode($data);
        exit;
    }
}
?>
