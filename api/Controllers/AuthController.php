<?php
namespace Api\Controllers;

use Api\Core\Controller;
use Api\Models\User;

class AuthController extends Controller {
    private User $userModel;

    public function __construct() {
        $this->userModel = new User();
    }

    public function handleRegister() {
        $data = $this->getPostData();

        $name = trim($data['name'] ?? '');
        $email = trim($data['email'] ?? '');
        $password = $data['password'] ?? '';

        if (empty($name) || strlen($name) < 2) {
            $this->jsonResponse(['success' => false, 'message' => 'Name must be at least 2 characters']);
        }
        if (empty($email) || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $this->jsonResponse(['success' => false, 'message' => 'Please enter a valid email']);
        }
        if (empty($password) || strlen($password) < 6) {
            $this->jsonResponse(['success' => false, 'message' => 'Password must be at least 6 characters']);
        }

        if ($this->userModel->findByEmail($email)) {
            $this->jsonResponse(['success' => false, 'message' => 'An account with this email already exists']);
        }

        $hash = password_hash($password, PASSWORD_DEFAULT);
        $userId = $this->userModel->create($name, $email, $hash);

        $_SESSION['user_id'] = $userId;
        $_SESSION['user_name'] = $name;
        $_SESSION['user_email'] = $email;

        $this->jsonResponse([
            'success' => true,
            'message' => 'Account created successfully',
            'user' => [
                'id' => (int)$userId,
                'name' => $name,
                'email' => $email
            ]
        ]);
    }

    public function handleLogin() {
        $data = $this->getPostData();

        $email = trim($data['email'] ?? '');
        $password = $data['password'] ?? '';

        if (empty($email) || empty($password)) {
            $this->jsonResponse(['success' => false, 'message' => 'Email and password are required']);
        }

        $user = $this->userModel->findByEmail($email);

        if (!$user || !password_verify($password, $user['password_hash'])) {
            $this->jsonResponse(['success' => false, 'message' => 'Invalid email or password']);
        }

        $_SESSION['user_id'] = $user['id'];
        $_SESSION['user_name'] = $user['full_name'];
        $_SESSION['user_email'] = $user['email'];

        $this->jsonResponse([
            'success' => true,
            'message' => 'Login successful',
            'user' => [
                'id' => (int)$user['id'],
                'name' => $user['full_name'],
                'email' => $user['email']
            ]
        ]);
    }

    public function handleLogout() {
        session_destroy();
        $this->jsonResponse(['success' => true, 'message' => 'Logged out']);
    }

    public function handleCheck() {
        if (isset($_SESSION['user_id'])) {
            $this->jsonResponse([
                'success' => true,
                'loggedIn' => true,
                'user' => [
                    'id' => (int)$_SESSION['user_id'],
                    'name' => $_SESSION['user_name'],
                    'email' => $_SESSION['user_email']
                ]
            ]);
        } else {
            $this->jsonResponse(['success' => true, 'loggedIn' => false]);
        }
    }
}
?>
