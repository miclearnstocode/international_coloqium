from flask import current_app, jsonify, request


def internal_error_response(detail, status=500):
    current_app.logger.exception(
        'Request failed while handling %s %s', request.method, request.path
    )
    return jsonify({'detail': detail}), status
