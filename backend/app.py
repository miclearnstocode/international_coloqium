from functools import wraps
from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from flask_jwt_extended import JWTManager, get_jwt_identity, verify_jwt_in_request
from datetime import timedelta
from werkzeug.exceptions import HTTPException
from werkzeug.middleware.proxy_fix import ProxyFix
import os
from routes import ALL_BLUEPRINTS
from models import (db, User, SUC,)

load_dotenv()
MAIL_SERVER = os.getenv('MAIL_SERVER', 'smtp.gmail.com')
MAIL_PORT = int(os.getenv('MAIL_PORT', 587))
MAIL_USERNAME = os.getenv('MAIL_USERNAME')
MAIL_PASSWORD = os.getenv('MAIL_PASSWORD')
MAIL_FROM = os.getenv('MAIL_FROM', MAIL_USERNAME)
MAIL_FROM_NAME = os.getenv('MAIL_FROM_NAME', 'Symposium Portal')

app = Flask(__name__)
environment = os.getenv('FLASK_ENV', '').lower()
development = environment not in ('production', 'prod')
secret_key = os.getenv('SECRET_KEY')
jwt_secret_key = os.getenv('JWT_SECRET_KEY')
if development:
    secret_key = secret_key or 'development-only-secret-change-me'
    jwt_secret_key = jwt_secret_key or secret_key
app.config.update(
    MAIL_SERVER=MAIL_SERVER,
    MAIL_PORT=MAIL_PORT,
    MAIL_USERNAME=MAIL_USERNAME,
    MAIL_PASSWORD=MAIL_PASSWORD,
    MAIL_FROM=MAIL_FROM,
    MAIL_FROM_NAME=MAIL_FROM_NAME,
)
if environment in ('production', 'prod') and (not secret_key or not jwt_secret_key):
    raise RuntimeError('SECRET_KEY and JWT_SECRET_KEY must be configured in production')
app.config['SECRET_KEY'] = secret_key
app.config['JWT_SECRET_KEY'] = jwt_secret_key
app.config['JWT_TOKEN_LOCATION'] = ['cookies', 'headers']
app.config['JWT_ACCESS_COOKIE_NAME'] = 'access_token'
app.config['JWT_REFRESH_COOKIE_NAME'] = 'refresh_token'
app.config['JWT_ACCESS_TOKEN_EXPIRES'] = timedelta(minutes=15)
app.config['JWT_REFRESH_TOKEN_EXPIRES'] = timedelta(days=14)
app.config['JWT_COOKIE_SECURE'] = os.getenv('COOKIE_SECURE', 'false').lower() == 'true'
app.config['JWT_COOKIE_SAMESITE'] = os.getenv('COOKIE_SAMESITE', 'Lax')
app.config['JWT_COOKIE_CSRF_PROTECT'] = os.getenv('COOKIE_CSRF_PROTECT', 'false').lower() == 'true'
app.config['SQLALCHEMY_DATABASE_URI'] = os.getenv('DATABASE_URL', 'mysql+pymysql://root:@127.0.0.1:3306/researchdb')
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['LOGIN_RATE_LIMIT_PATH'] = os.getenv('LOGIN_RATE_LIMIT_PATH')
trusted_proxy_hops = int(os.getenv('TRUSTED_PROXY_HOPS', '0'))
if trusted_proxy_hops > 0:
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=trusted_proxy_hops)
app.config['MAX_CONTENT_LENGTH'] = 64 * 1024 * 1024
app.config['PAYMENT_PROOF_DIR'] = os.path.abspath(os.getenv(
    'PAYMENT_PROOF_DIR', os.path.join(app.instance_path, 'payment-proofs')
)) 

db.init_app(app)     
jwt = JWTManager(app)

# CORS configuration
cors_origins = os.getenv('CORS_ORIGINS')
allowed_origins = (
    [origin.strip() for origin in cors_origins.split(',') if origin.strip()]
    if cors_origins
    else ["http://localhost:3006", "http://127.0.0.1:3006", "http://localhost:5000", "http://127.0.0.1:5000", "https://symposium.capsu.edu.ph"]
)
CORS(app,
     origins=allowed_origins,
     supports_credentials=True,
     allow_headers=["Content-Type", "Authorization", "Accept", "X-Requested-With", "Idempotency-Key"],
     expose_headers=["Content-Type", "Authorization"],
     methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"], max_age=3600)


@jwt.unauthorized_loader
def missing_token_callback(reason):
    return jsonify({ "detail": "Missing authorization token", "error": "unauthorized"}), 401

@jwt.invalid_token_loader
def invalid_token_callback(reason):
    return jsonify({ "detail": "Invalid authorization token", "error": "invalid_token" }), 422

@jwt.expired_token_loader
def expired_token_callback(jwt_header, jwt_payload):
    return jsonify({ "detail": "Token has expired. Please login again.", "error": "token_expired" }), 401

@jwt.revoked_token_loader
def revoked_token_callback(jwt_header, jwt_payload):
    return jsonify({ "detail": "Token has been revoked", "error": "token_revoked"}), 401
    
with app.app_context():
    db.create_all()

# ── Register blueprints ──
for bp in ALL_BLUEPRINTS:
    app.register_blueprint(bp)

@app.before_request
def handle_options():
    if request.method == "OPTIONS":
        return jsonify({}), 200

@app.errorhandler(Exception)
def handle_exception(e):
    if isinstance(e, HTTPException):
        response = e.get_response()
        response.set_data(app.json.dumps({"msg": e.description}))
        response.mimetype = "application/json"
        return response
    app.logger.exception("Unhandled request error")
    return jsonify({"error": "Internal server error"}), 500

def super_admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if request.method == 'OPTIONS':
            return jsonify({}), 200

        verify_jwt_in_request()
        user_id = int(get_jwt_identity())   
        user = User.query.get(user_id)
        if not user or user.role != 'admin':
            return jsonify({"detail": "Super admin access required"}), 403
        return fn(*args, **kwargs)
    return wrapper

@app.route('/')
def home():
    return jsonify({"message": "International Colloquium Backend is running!"})

@app.route('/api/test-cors', methods=['GET', 'OPTIONS'])
def test_cors():
    if request.method == 'OPTIONS':
        return jsonify({})
    return jsonify({"message": "CORS is working!"})

@app.route('/api/sucs/add', methods=['POST', 'OPTIONS'])
def add_suc():
    if request.method == 'OPTIONS':
        return jsonify({})
    try:
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            return jsonify({"detail": "Send university/agency details as JSON"}), 400
        name = data.get('name', '').strip()
        region = data.get('region', 'National')
        
        if not name:
            return jsonify({"detail": "University/Agency name is required"}), 400
        
        # Check if already exists
        existing_suc = SUC.query.filter_by(name=name).first()
        if existing_suc:
            return jsonify({"message": "University/Agency already exists", "id": existing_suc.id}), 200
        
        new_suc = SUC(name=name,region=region, abbreviation='', type='Other', is_active=True)
        
        db.session.add(new_suc)
        db.session.commit()
        
        return jsonify({ "message": "University/Agency added successfully", "id": new_suc.id, "name": new_suc.name}), 201
        
    except Exception:
        db.session.rollback()
        app.logger.exception('Could not add university or agency')
        return jsonify({"detail": "Could not add the university or agency. Please try again."}), 500

@app.route('/api/sucs', methods=['GET', 'OPTIONS'])
def get_sucs():
    if request.method == 'OPTIONS':
        return jsonify({})
    try:
        sucs = SUC.query.filter_by(is_active=True).order_by(SUC.name).all()
        result = [{'id': s.id, 'region': s.region, 'name': s.name, 'abbreviation': s.abbreviation} for s in sucs]
        return jsonify(result), 200
    except Exception:
        app.logger.exception('Could not load universities and agencies')
        return jsonify({"detail": "Could not load universities and agencies. Please try again."}), 500


@app.route("/health", methods=["GET"])
def health():
    return {"status": "ok"}, 200

if __name__ == '__main__':
    app.run(debug=False, port=5200, host='127.0.0.1', use_reloader=False)