locals {
  docs_fqdn = "${var.subdomain}.${var.domain_name}"
}

data "aws_caller_identity" "current" {}

# The shared hosted zone, held outside every stack so rebuilds never orphan
# the registrar's nameserver delegation.
data "aws_route53_zone" "main" {
  name = var.domain_name
}

# --- Certificate (DNS-validated in the shared zone) -------------------------

resource "aws_acm_certificate" "docs" {
  domain_name       = local.docs_fqdn
  validation_method = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_route53_record" "docs_cert_validation" {
  for_each = {
    for dvo in aws_acm_certificate.docs.domain_validation_options : dvo.domain_name => {
      name   = dvo.resource_record_name
      type   = dvo.resource_record_type
      record = dvo.resource_record_value
    }
  }

  zone_id         = data.aws_route53_zone.main.zone_id
  name            = each.value.name
  type            = each.value.type
  records         = [each.value.record]
  ttl             = 60
  allow_overwrite = true
}

resource "aws_acm_certificate_validation" "docs" {
  certificate_arn         = aws_acm_certificate.docs.arn
  validation_record_fqdns = [for r in aws_route53_record.docs_cert_validation : r.fqdn]
}

# --- Private S3 bucket, readable only by this CloudFront distribution -------

resource "aws_s3_bucket" "docs" {
  bucket = "vms-docs-site-${data.aws_caller_identity.current.account_id}"
}

resource "aws_s3_bucket_public_access_block" "docs" {
  bucket                  = aws_s3_bucket.docs.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_policy" "docs" {
  bucket = aws_s3_bucket.docs.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "AllowCloudFrontOAC"
      Effect    = "Allow"
      Principal = { Service = "cloudfront.amazonaws.com" }
      Action    = "s3:GetObject"
      Resource  = "${aws_s3_bucket.docs.arn}/*"
      Condition = {
        StringEquals = { "AWS:SourceArn" = aws_cloudfront_distribution.docs.arn }
      }
    }]
  })

  depends_on = [aws_s3_bucket_public_access_block.docs]
}

# --- CloudFront --------------------------------------------------------------

resource "aws_cloudfront_origin_access_control" "docs" {
  name                              = "vms-docs-oac"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# The Next config's X-Robots-Tag header does not survive static export, so
# CloudFront adds it instead: shared by link, not by search engine.
resource "aws_cloudfront_response_headers_policy" "docs" {
  name = "vms-docs-headers"

  custom_headers_config {
    items {
      header   = "X-Robots-Tag"
      value    = "noindex, nofollow"
      override = true
    }
  }

  security_headers_config {
    content_type_options {
      override = true
    }
    frame_options {
      frame_option = "DENY"
      override     = true
    }
    strict_transport_security {
      access_control_max_age_sec = 31536000
      include_subdomains         = false
      override                   = true
    }
  }
}

resource "aws_cloudfront_distribution" "docs" {
  enabled             = true
  comment             = "VMS API reference (apps/docs static export)"
  default_root_object = "index.html"
  aliases             = [local.docs_fqdn]
  price_class         = "PriceClass_100"
  is_ipv6_enabled     = true

  origin {
    domain_name              = aws_s3_bucket.docs.bucket_regional_domain_name
    origin_id                = "s3-docs"
    origin_access_control_id = aws_cloudfront_origin_access_control.docs.id
  }

  default_cache_behavior {
    target_origin_id           = "s3-docs"
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    response_headers_policy_id = aws_cloudfront_response_headers_policy.docs.id
    # AWS managed "CachingOptimized" policy. deploy-docs.sh invalidates on
    # every deploy, so long edge TTLs are safe.
    cache_policy_id = "658327ea-f89d-4fab-a63d-7e88639e58f6"
  }

  # The export ships a 404.html; surface it for unknown paths.
  custom_error_response {
    error_code         = 403 # S3+OAC returns 403 for missing keys
    response_code      = 404
    response_page_path = "/404.html"
  }
  custom_error_response {
    error_code         = 404
    response_code      = 404
    response_page_path = "/404.html"
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    acm_certificate_arn      = aws_acm_certificate_validation.docs.certificate_arn
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }
}

# --- DNS ---------------------------------------------------------------------

resource "aws_route53_record" "docs_a" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = local.docs_fqdn
  type    = "A"

  alias {
    name                   = aws_cloudfront_distribution.docs.domain_name
    zone_id                = aws_cloudfront_distribution.docs.hosted_zone_id
    evaluate_target_health = false
  }
}

resource "aws_route53_record" "docs_aaaa" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = local.docs_fqdn
  type    = "AAAA"

  alias {
    name                   = aws_cloudfront_distribution.docs.domain_name
    zone_id                = aws_cloudfront_distribution.docs.hosted_zone_id
    evaluate_target_health = false
  }
}
