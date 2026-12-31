output "docs_url" {
  description = "Public URL of the API reference."
  value       = "https://${local.docs_fqdn}"
}

output "bucket_name" {
  description = "S3 bucket deploy-docs.sh syncs the static export into."
  value       = aws_s3_bucket.docs.bucket
}

output "distribution_id" {
  description = "CloudFront distribution deploy-docs.sh invalidates."
  value       = aws_cloudfront_distribution.docs.id
}
