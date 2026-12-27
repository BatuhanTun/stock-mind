function handler(event) {
  var request = event.request;
  var uri = request.uri;
  var lastSegment = uri.slice(uri.lastIndexOf('/') + 1);

  if (uri !== '/api' && lastSegment.indexOf('.') === -1) {
    request.uri = '/index.html';
  }

  return request;
}
