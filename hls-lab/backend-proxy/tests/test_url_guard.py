import pytest
from url_guard import UnsafeURL, _validate


@pytest.mark.parametrize("url", [
    "file:///etc/passwd",
    "http://127.0.0.1/private",
    "http://10.0.0.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://localhost/",
    "http://example.com:8080/",
    "https://user:pass@example.com/",
])
def test_rejects_unsafe_url_forms(url):
    with pytest.raises(UnsafeURL):
        _validate(url)


def test_accepts_public_ip():
    assert _validate("https://1.1.1.1/dns-query") == "https://1.1.1.1/dns-query"
