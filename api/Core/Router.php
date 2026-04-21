<?php
namespace Api\Core;

class Router {
    public function dispatch() {
        $action = $_GET['action'] ?? $_POST['action'] ?? '';
        
        switch ($action) {
            // Auth routes
            case 'register':
            case 'login':
            case 'logout':
            case 'check':
                $controller = new \Api\Controllers\AuthController();
                $method = 'handle' . str_replace('_', '', ucwords($action, '_'));
                $controller->$method();
                break;

            // Member routes
            case 'add_member':
            case 'get_members':
            case 'delete_member':
                $controller = new \Api\Controllers\MemberController();
                $method = 'handle' . str_replace('_', '', ucwords($action, '_'));
                $controller->$method();
                break;

            // Expense routes
            case 'add_expense':
            case 'get_expenses':
            case 'delete_expense':
            case 'edit_expense':
            case 'get_all':
            case 'clear_all':
                $controller = new \Api\Controllers\ExpenseController();
                $method = 'handle' . str_replace('_', '', ucwords($action, '_'));
                $controller->$method();
                break;

            default:
                http_response_code(404);
                echo json_encode(['success' => false, 'message' => 'Endpoint not found or invalid action']);
        }
    }
}
?>
